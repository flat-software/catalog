/*
 * Flatport secret-portal-bridge
 *
 * Per-app in-sandbox FreeDesktop Secret Service -> org.freedesktop.portal.Secret
 * D-Bus bridge. Listens on a private Unix socket inside the app's own sandbox,
 * forwards all non-Secret-Service D-Bus messages (including SCM_RIGHTS file
 * descriptors) verbatim to the real host session bus, and serves
 * org.freedesktop.secrets locally using libsecret's SecretFileBackend (which
 * derives its per-app encryption key from org.freedesktop.portal.Secret).
 *
 * This allows direct D-Bus Secret Service clients (such as Rust crates using
 * zbus-secret-service-keyring-store) to store encrypted secrets without
 * needing --talk-name=org.freedesktop.secrets on the host session bus.
 */

#define _GNU_SOURCE
#include <errno.h>
#include <poll.h>
#include <signal.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/prctl.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/un.h>
#include <unistd.h>

#include <gio/gio.h>
#include <gio/gunixfdlist.h>
#include <gio/gunixfdmessage.h>
#include <gio/gunixsocketaddress.h>
#include <glib.h>
#include <libsecret/secret.h>

#include <openssl/bn.h>
#include <openssl/crypto.h>
#include <openssl/evp.h>
#include <openssl/kdf.h>
#include <openssl/rand.h>

#define VIRTUAL_BUS_NAME ":1.flatport_secrets"
#define SERVICE_PATH "/org/freedesktop/secrets"
#define COLLECTION_PATH "/org/freedesktop/secrets/collection/default"
#define SESSION_PREFIX "/org/freedesktop/secrets/session/s"
#define ITEM_PREFIX "/org/freedesktop/secrets/collection/default/i"
#define MAX_DBUS_MSG_BYTES (16 * 1024 * 1024)

static volatile sig_atomic_t g_shutdown = 0;

typedef struct {
    gchar *path;
    gboolean encrypted;
    unsigned char aes_key[16];
} SecretSession;

typedef struct {
    gchar *path;
    gchar *label;
    GHashTable *attributes; /* gchar* -> gchar* */
    gchar *schema_name;
    guint64 created;
    guint64 modified;
} CachedItem;

typedef struct {
    GMutex lock;
    GHashTable *sessions; /* path -> SecretSession* */
    GHashTable *items;    /* path -> CachedItem* */
    guint64 next_session_id;
    guint64 next_item_id;
} BridgeState;

static void on_signal(int sig) {
    (void)sig;
    g_shutdown = 1;
}

static void secret_session_free(gpointer data) {
    SecretSession *s = (SecretSession *)data;
    if (!s) return;
    OPENSSL_cleanse(s->aes_key, sizeof(s->aes_key));
    g_free(s->path);
    g_free(s);
}

static void cached_item_free(gpointer data) {
    CachedItem *it = (CachedItem *)data;
    if (!it) return;
    g_free(it->path);
    g_free(it->label);
    g_free(it->schema_name);
    if (it->attributes) g_hash_table_unref(it->attributes);
    g_free(it);
}

static SecretSchema *build_dynamic_schema(const gchar *schema_name, GHashTable *attrs) {
    SecretSchema *schema = g_new0(SecretSchema, 1);
    schema->name = g_strdup((schema_name && schema_name[0]) ? schema_name : "org.freedesktop.Secret.Generic");
    schema->flags = SECRET_SCHEMA_DONT_MATCH_NAME;

    GHashTableIter iter;
    gpointer k, v;
    int idx = 0;
    if (attrs) {
        g_hash_table_iter_init(&iter, attrs);
        while (g_hash_table_iter_next(&iter, &k, &v) && idx < 31) {
            const gchar *key = (const gchar *)k;
            if (g_strcmp0(key, "xdg:schema") == 0) continue;
            schema->attributes[idx].name = g_strdup(key);
            schema->attributes[idx].type = SECRET_SCHEMA_ATTRIBUTE_STRING;
            idx++;
        }
    }
    schema->attributes[idx].name = NULL;
    return schema;
}

static void free_dynamic_schema(SecretSchema *schema) {
    if (!schema) return;
    g_free((gchar *)schema->name);
    for (int i = 0; i < 32 && schema->attributes[i].name != NULL; i++) {
        g_free((gchar *)schema->attributes[i].name);
    }
    g_free(schema);
}

/* Strip xdg:schema into out_schema_name and return a clean attribute copy */
static GHashTable *clean_attrs_for_libsecret(GHashTable *raw, gchar **out_schema_name) {
    GHashTable *clean = g_hash_table_new_full(g_str_hash, g_str_equal, g_free, g_free);
    const gchar *sname = NULL;
    if (raw) {
        GHashTableIter iter;
        gpointer k, v;
        g_hash_table_iter_init(&iter, raw);
        while (g_hash_table_iter_next(&iter, &k, &v)) {
            const gchar *ks = (const gchar *)k;
            const gchar *vs = (const gchar *)v;
            if (!ks || !vs) continue;
            if (g_strcmp0(ks, "xdg:schema") == 0) {
                sname = vs;
                continue;
            }
            g_hash_table_insert(clean, g_strdup(ks), g_strdup(vs));
        }
    }
    if (out_schema_name) {
        *out_schema_name = g_strdup(sname ? sname : "org.freedesktop.Secret.Generic");
    }
    return clean;
}

static gboolean dh_exchange_and_derive_key(const unsigned char *peer_pub,
                                           size_t peer_pub_len,
                                           unsigned char **out_my_pub,
                                           size_t *out_my_pub_len,
                                           unsigned char out_aes_key[16]) {
    gboolean ok = FALSE;
    BN_CTX *ctx = BN_CTX_new();
    BIGNUM *p = BN_get_rfc2409_prime_1024(NULL);
    BIGNUM *g = BN_new();
    BIGNUM *priv = BN_new();
    BIGNUM *pub = BN_new();
    BIGNUM *peer = BN_bin2bn(peer_pub, (int)peer_pub_len, NULL);
    BIGNUM *shared = BN_new();
    unsigned char shared_buf[128];
    EVP_PKEY_CTX *kctx = NULL;

    if (!ctx || !p || !g || !priv || !pub || !peer || !shared) goto cleanup;
    if (!BN_set_word(g, 2)) goto cleanup;
    if (!BN_rand(priv, 1024, BN_RAND_TOP_ANY, BN_RAND_BOTTOM_ANY)) goto cleanup;
    if (!BN_mod_exp(pub, g, priv, p, ctx)) goto cleanup;
    if (!BN_mod_exp(shared, peer, priv, p, ctx)) goto cleanup;

    /* Per FreeDesktop Secret Service spec: shared secret is 128-byte big-endian, zero-padded on left */
    memset(shared_buf, 0, sizeof(shared_buf));
    if (BN_bn2binpad(shared, shared_buf, sizeof(shared_buf)) != (int)sizeof(shared_buf)) {
        goto cleanup;
    }

    /* HKDF-SHA256 with empty salt and empty info -> 16-byte AES-128 key */
    kctx = EVP_PKEY_CTX_new_id(EVP_PKEY_HKDF, NULL);
    if (!kctx) goto cleanup;
    size_t key_len = 16;
    if (EVP_PKEY_derive_init(kctx) <= 0 ||
        EVP_PKEY_CTX_set_hkdf_md(kctx, EVP_sha256()) <= 0 ||
        EVP_PKEY_CTX_set1_hkdf_salt(kctx, (const unsigned char *)"", 0) <= 0 ||
        EVP_PKEY_CTX_set1_hkdf_key(kctx, shared_buf, sizeof(shared_buf)) <= 0 ||
        EVP_PKEY_CTX_add1_hkdf_info(kctx, (const unsigned char *)"", 0) <= 0 ||
        EVP_PKEY_derive(kctx, out_aes_key, &key_len) <= 0 ||
        key_len != 16) {
        goto cleanup;
    }

    int pub_len = BN_num_bytes(pub);
    unsigned char *my_pub = g_malloc((size_t)pub_len);
    BN_bn2bin(pub, my_pub);
    *out_my_pub = my_pub;
    *out_my_pub_len = (size_t)pub_len;
    ok = TRUE;

cleanup:
    OPENSSL_cleanse(shared_buf, sizeof(shared_buf));
    if (kctx) EVP_PKEY_CTX_free(kctx);
    BN_clear_free(shared);
    BN_free(peer);
    BN_free(pub);
    BN_clear_free(priv);
    BN_free(g);
    BN_free(p);
    BN_CTX_free(ctx);
    return ok;
}

static gboolean aes128_cbc_encrypt(const unsigned char key[16],
                                   const unsigned char *plain,
                                   size_t plain_len,
                                   unsigned char out_iv[16],
                                   unsigned char **out_ct,
                                   size_t *out_ct_len) {
    if (RAND_bytes(out_iv, 16) != 1) return FALSE;
    EVP_CIPHER_CTX *ctx = EVP_CIPHER_CTX_new();
    if (!ctx) return FALSE;
    unsigned char *buf = g_malloc(plain_len + 32);
    int len1 = 0, len2 = 0;
    gboolean ok = EVP_EncryptInit_ex(ctx, EVP_aes_128_cbc(), NULL, key, out_iv) == 1 &&
                  EVP_EncryptUpdate(ctx, buf, &len1, plain, (int)plain_len) == 1 &&
                  EVP_EncryptFinal_ex(ctx, buf + len1, &len2) == 1;
    EVP_CIPHER_CTX_free(ctx);
    if (!ok) {
        g_free(buf);
        return FALSE;
    }
    *out_ct = buf;
    *out_ct_len = (size_t)(len1 + len2);
    return TRUE;
}

static gboolean aes128_cbc_decrypt(const unsigned char key[16],
                                   const unsigned char *iv,
                                   size_t iv_len,
                                   const unsigned char *ct,
                                   size_t ct_len,
                                   unsigned char **out_plain,
                                   size_t *out_plain_len) {
    if (iv_len != 16) return FALSE;
    EVP_CIPHER_CTX *ctx = EVP_CIPHER_CTX_new();
    if (!ctx) return FALSE;
    unsigned char *buf = g_malloc(ct_len + 32);
    int len1 = 0, len2 = 0;
    gboolean ok = EVP_DecryptInit_ex(ctx, EVP_aes_128_cbc(), NULL, key, iv) == 1 &&
                  EVP_DecryptUpdate(ctx, buf, &len1, ct, (int)ct_len) == 1 &&
                  EVP_DecryptFinal_ex(ctx, buf + len1, &len2) == 1;
    EVP_CIPHER_CTX_free(ctx);
    if (!ok) {
        OPENSSL_cleanse(buf, ct_len + 32);
        g_free(buf);
        return FALSE;
    }
    *out_plain = buf;
    *out_plain_len = (size_t)(len1 + len2);
    return TRUE;
}

static gboolean attrs_equal(GHashTable *a, GHashTable *b) {
    if (g_hash_table_size(a) != g_hash_table_size(b)) return FALSE;
    GHashTableIter iter;
    gpointer k, v;
    g_hash_table_iter_init(&iter, a);
    while (g_hash_table_iter_next(&iter, &k, &v)) {
        const gchar *bv = g_hash_table_lookup(b, k);
        if (!bv || g_strcmp0((const gchar *)v, bv) != 0) return FALSE;
    }
    return TRUE;
}

/* Register or reuse a CachedItem for a SecretRetrievable */
static const gchar *register_retrievable_locked(BridgeState *st, SecretRetrievable *ret) {
    GHashTable *raw_attrs = secret_retrievable_get_attributes(ret);
    gchar *schema_name = NULL;
    GHashTable *clean_attrs = clean_attrs_for_libsecret(raw_attrs, &schema_name);
    gchar *label = secret_retrievable_get_label(ret);
    guint64 created = secret_retrievable_get_created(ret);
    guint64 modified = secret_retrievable_get_modified(ret);
    if (raw_attrs) g_hash_table_unref(raw_attrs);

    GHashTableIter iter;
    gpointer k, v;
    g_hash_table_iter_init(&iter, st->items);
    while (g_hash_table_iter_next(&iter, &k, &v)) {
        CachedItem *existing = (CachedItem *)v;
        if (attrs_equal(existing->attributes, clean_attrs)) {
            g_free(existing->label);
            existing->label = label ? label : g_strdup("");
            g_free(existing->schema_name);
            existing->schema_name = schema_name;
            existing->created = created;
            existing->modified = modified;
            g_hash_table_unref(clean_attrs);
            return existing->path;
        }
    }

    st->next_item_id++;
    CachedItem *it = g_new0(CachedItem, 1);
    it->path = g_strdup_printf("%s%" G_GUINT64_FORMAT, ITEM_PREFIX, st->next_item_id);
    it->label = label ? label : g_strdup("");
    it->attributes = clean_attrs;
    it->schema_name = schema_name;
    it->created = created;
    it->modified = modified;
    g_hash_table_insert(st->items, g_strdup(it->path), it);
    return it->path;
}

static GHashTable *variant_dict_to_hash(GVariant *dict) {
    GHashTable *h = g_hash_table_new_full(g_str_hash, g_str_equal, g_free, g_free);
    GVariantIter iter;
    const gchar *k = NULL;
    const gchar *v = NULL;
    g_variant_iter_init(&iter, dict);
    while (g_variant_iter_next(&iter, "{&s&s}", &k, &v)) {
        g_hash_table_insert(h, g_strdup(k), g_strdup(v));
    }
    return h;
}

static GVariant *hash_to_variant_dict(GHashTable *h, const gchar *schema_name) {
    GVariantBuilder b;
    g_variant_builder_init(&b, G_VARIANT_TYPE("a{ss}"));
    if (h) {
        GHashTableIter iter;
        gpointer k, v;
        g_hash_table_iter_init(&iter, h);
        while (g_hash_table_iter_next(&iter, &k, &v)) {
            g_variant_builder_add(&b, "{ss}", (const gchar *)k, (const gchar *)v);
        }
    }
    if (schema_name && schema_name[0] && (!h || !g_hash_table_contains(h, "xdg:schema"))) {
        g_variant_builder_add(&b, "{ss}", "xdg:schema", schema_name);
    }
    return g_variant_builder_end(&b);
}

static GVariant *build_secret_tuple(BridgeState *st,
                                    const gchar *session_path,
                                    const unsigned char *plain,
                                    size_t plain_len,
                                    const gchar *content_type) {
    SecretSession *sess = g_hash_table_lookup(st->sessions, session_path);
    GVariant *params_v = NULL;
    GVariant *val_v = NULL;

    if (sess && sess->encrypted) {
        unsigned char iv[16];
        unsigned char *ct = NULL;
        size_t ct_len = 0;
        if (!aes128_cbc_encrypt(sess->aes_key, plain, plain_len, iv, &ct, &ct_len)) {
            return NULL;
        }
        params_v = g_variant_new_fixed_array(G_VARIANT_TYPE_BYTE, iv, 16, 1);
        val_v = g_variant_new_fixed_array(G_VARIANT_TYPE_BYTE, ct, ct_len, 1);
        g_free(ct);
    } else {
        params_v = g_variant_new_fixed_array(G_VARIANT_TYPE_BYTE, NULL, 0, 1);
        val_v = g_variant_new_fixed_array(G_VARIANT_TYPE_BYTE, plain, plain_len, 1);
    }

    return g_variant_new("(o@ay@ays)",
                         session_path,
                         params_v,
                         val_v,
                         content_type ? content_type : "text/plain");
}

static gboolean unpack_secret_tuple(BridgeState *st,
                                    GVariant *secret_tuple,
                                    unsigned char **out_plain,
                                    size_t *out_plain_len,
                                    gchar **out_content_type) {
    const gchar *session_path = NULL;
    GVariant *params_v = NULL;
    GVariant *val_v = NULL;
    const gchar *ctype = NULL;
    g_variant_get(secret_tuple, "(&o@ay@ay&s)", &session_path, &params_v, &val_v, &ctype);

    gsize params_len = 0, val_len = 0;
    const unsigned char *params = g_variant_get_fixed_array(params_v, &params_len, 1);
    const unsigned char *val = g_variant_get_fixed_array(val_v, &val_len, 1);

    SecretSession *sess = g_hash_table_lookup(st->sessions, session_path);
    gboolean ok = FALSE;
    if (sess && sess->encrypted) {
        ok = aes128_cbc_decrypt(sess->aes_key, params, params_len, val, val_len,
                                out_plain, out_plain_len);
    } else {
        unsigned char *copy = g_malloc(val_len + 1);
        if (val_len > 0) memcpy(copy, val, val_len);
        copy[val_len] = '\0';
        *out_plain = copy;
        *out_plain_len = val_len;
        ok = TRUE;
    }

    if (ok && out_content_type) {
        *out_content_type = g_strdup(ctype && ctype[0] ? ctype : "text/plain");
    }
    g_variant_unref(params_v);
    g_variant_unref(val_v);
    return ok;
}

static gboolean store_secret_in_libsecret(const gchar *schema_name,
                                          GHashTable *clean_attrs,
                                          const gchar *label,
                                          const unsigned char *plain,
                                          size_t plain_len,
                                          const gchar *content_type,
                                          GError **error) {
    SecretSchema *schema = build_dynamic_schema(schema_name, clean_attrs);
    SecretValue *sv = secret_value_new((const gchar *)plain, (gssize)plain_len,
                                       content_type ? content_type : "text/plain");
    gboolean ok = secret_password_storev_binary_sync(
        schema, clean_attrs, SECRET_COLLECTION_DEFAULT,
        label && label[0] ? label : "Secret", sv, NULL, error);
    secret_value_unref(sv);
    free_dynamic_schema(schema);
    return ok;
}

static SecretValue *lookup_item_secret(CachedItem *it, GError **error) {
    SecretSchema *schema = build_dynamic_schema(it->schema_name, it->attributes);
    SecretValue *val = secret_password_lookupv_binary_sync(schema, it->attributes, NULL, error);
    free_dynamic_schema(schema);
    return val;
}

static GPtrArray *search_matching_item_paths(BridgeState *st, GHashTable *attrs, GError **error) {
    gchar *schema_name = NULL;
    GHashTable *clean = clean_attrs_for_libsecret(attrs, &schema_name);
    SecretSchema *schema = g_hash_table_size(clean) > 0 ? build_dynamic_schema(schema_name, clean) : NULL;

    GList *results = secret_password_searchv_sync(
        schema, clean, SECRET_SEARCH_ALL | SECRET_SEARCH_UNLOCK, NULL, error);

    if (schema) free_dynamic_schema(schema);
    g_hash_table_unref(clean);
    g_free(schema_name);

    GPtrArray *paths = g_ptr_array_new_with_free_func(g_free);
    for (GList *l = results; l != NULL; l = l->next) {
        SecretRetrievable *ret = SECRET_RETRIEVABLE(l->data);
        const gchar *p = register_retrievable_locked(st, ret);
        g_ptr_array_add(paths, g_strdup(p));
    }
    g_list_free_full(results, g_object_unref);
    return paths;
}

static GDBusMessage *handle_local_dbus_call(BridgeState *st, GDBusMessage *req) {
    const gchar *dest = g_dbus_message_get_destination(req);
    const gchar *iface = g_dbus_message_get_interface(req);
    const gchar *member = g_dbus_message_get_member(req);
    const gchar *path = g_dbus_message_get_path(req);
    GVariant *body = g_dbus_message_get_body(req);

    /* Intercept org.freedesktop.DBus discovery queries for org.freedesktop.secrets */
    if (g_strcmp0(dest, "org.freedesktop.DBus") == 0 &&
        g_strcmp0(iface, "org.freedesktop.DBus") == 0 && body) {
        if (g_strcmp0(member, "NameHasOwner") == 0) {
            const gchar *name = NULL;
            g_variant_get(body, "(&s)", &name);
            if (g_strcmp0(name, "org.freedesktop.secrets") == 0) {
                GDBusMessage *rep = g_dbus_message_new_method_reply(req);
                g_dbus_message_set_sender(rep, "org.freedesktop.DBus");
                g_dbus_message_set_body(rep, g_variant_new("(b)", TRUE));
                return rep;
            }
        } else if (g_strcmp0(member, "GetNameOwner") == 0) {
            const gchar *name = NULL;
            g_variant_get(body, "(&s)", &name);
            if (g_strcmp0(name, "org.freedesktop.secrets") == 0) {
                GDBusMessage *rep = g_dbus_message_new_method_reply(req);
                g_dbus_message_set_sender(rep, "org.freedesktop.DBus");
                g_dbus_message_set_body(rep, g_variant_new("(s)", VIRTUAL_BUS_NAME));
                return rep;
            }
        } else if (g_strcmp0(member, "StartServiceByName") == 0) {
            const gchar *name = NULL;
            guint32 flags = 0;
            g_variant_get(body, "(&su)", &name, &flags);
            if (g_strcmp0(name, "org.freedesktop.secrets") == 0) {
                GDBusMessage *rep = g_dbus_message_new_method_reply(req);
                g_dbus_message_set_sender(rep, "org.freedesktop.DBus");
                g_dbus_message_set_body(rep, g_variant_new("(u)", 1u)); /* DBUS_START_REPLY_SUCCESS */
                return rep;
            }
        }
        return NULL;
    }

    if (g_strcmp0(dest, "org.freedesktop.secrets") != 0 &&
        g_strcmp0(dest, VIRTUAL_BUS_NAME) != 0) {
        return NULL;
    }

    GDBusMessage *reply = NULL;
    GError *err = NULL;

    g_mutex_lock(&st->lock);

    /* org.freedesktop.DBus.Peer */
    if (g_strcmp0(iface, "org.freedesktop.DBus.Peer") == 0 && g_strcmp0(member, "Ping") == 0) {
        reply = g_dbus_message_new_method_reply(req);
        goto done;
    }

    /* org.freedesktop.DBus.Properties */
    if (g_strcmp0(iface, "org.freedesktop.DBus.Properties") == 0 && body) {
        if (g_strcmp0(member, "Get") == 0) {
            const gchar *piface = NULL, *prop = NULL;
            g_variant_get(body, "(&s&s)", &piface, &prop);
            GVariant *val = NULL;

            if (g_strcmp0(piface, "org.freedesktop.Secret.Service") == 0 &&
                g_strcmp0(prop, "Collections") == 0) {
                const gchar *cols[] = { COLLECTION_PATH, NULL };
                val = g_variant_new_objv(cols, -1);
            } else if (g_strcmp0(piface, "org.freedesktop.Secret.Collection") == 0) {
                if (g_strcmp0(prop, "Locked") == 0) {
                    val = g_variant_new_boolean(FALSE);
                } else if (g_strcmp0(prop, "Label") == 0) {
                    val = g_variant_new_string("Default");
                } else if (g_strcmp0(prop, "Items") == 0) {
                    GHashTable *empty = g_hash_table_new(g_str_hash, g_str_equal);
                    GPtrArray *paths = search_matching_item_paths(st, empty, NULL);
                    g_hash_table_unref(empty);
                    GVariantBuilder b;
                    g_variant_builder_init(&b, G_VARIANT_TYPE("ao"));
                    for (guint i = 0; i < paths->len; i++) {
                        g_variant_builder_add(&b, "o", (const gchar *)g_ptr_array_index(paths, i));
                    }
                    g_ptr_array_unref(paths);
                    val = g_variant_builder_end(&b);
                } else if (g_strcmp0(prop, "Created") == 0 || g_strcmp0(prop, "Modified") == 0) {
                    val = g_variant_new_uint64(0);
                }
            } else if (g_strcmp0(piface, "org.freedesktop.Secret.Item") == 0) {
                CachedItem *it = g_hash_table_lookup(st->items, path);
                if (!it) {
                    reply = g_dbus_message_new_method_error(
                        req, "org.freedesktop.Secret.Error.NoSuchObject", "No such item");
                    goto done;
                }
                if (g_strcmp0(prop, "Locked") == 0) {
                    val = g_variant_new_boolean(FALSE);
                } else if (g_strcmp0(prop, "Label") == 0) {
                    val = g_variant_new_string(it->label ? it->label : "");
                } else if (g_strcmp0(prop, "Attributes") == 0) {
                    val = hash_to_variant_dict(it->attributes, it->schema_name);
                } else if (g_strcmp0(prop, "Created") == 0) {
                    val = g_variant_new_uint64(it->created);
                } else if (g_strcmp0(prop, "Modified") == 0) {
                    val = g_variant_new_uint64(it->modified);
                }
            }

            if (val) {
                reply = g_dbus_message_new_method_reply(req);
                g_dbus_message_set_body(reply, g_variant_new("(v)", val));
            } else {
                reply = g_dbus_message_new_method_error(
                    req, "org.freedesktop.DBus.Error.UnknownProperty", "Unknown property");
            }
            goto done;
        } else if (g_strcmp0(member, "GetAll") == 0) {
            const gchar *piface = NULL;
            g_variant_get(body, "(&s)", &piface);
            GVariantBuilder b;
            g_variant_builder_init(&b, G_VARIANT_TYPE("a{sv}"));
            if (g_strcmp0(piface, "org.freedesktop.Secret.Service") == 0) {
                const gchar *cols[] = { COLLECTION_PATH, NULL };
                g_variant_builder_add(&b, "{sv}", "Collections", g_variant_new_objv(cols, -1));
            } else if (g_strcmp0(piface, "org.freedesktop.Secret.Collection") == 0) {
                g_variant_builder_add(&b, "{sv}", "Locked", g_variant_new_boolean(FALSE));
                g_variant_builder_add(&b, "{sv}", "Label", g_variant_new_string("Default"));
                g_variant_builder_add(&b, "{sv}", "Created", g_variant_new_uint64(0));
                g_variant_builder_add(&b, "{sv}", "Modified", g_variant_new_uint64(0));
            } else if (g_strcmp0(piface, "org.freedesktop.Secret.Item") == 0) {
                CachedItem *it = g_hash_table_lookup(st->items, path);
                if (it) {
                    g_variant_builder_add(&b, "{sv}", "Locked", g_variant_new_boolean(FALSE));
                    g_variant_builder_add(&b, "{sv}", "Label", g_variant_new_string(it->label ? it->label : ""));
                    g_variant_builder_add(&b, "{sv}", "Attributes",
                                          hash_to_variant_dict(it->attributes, it->schema_name));
                    g_variant_builder_add(&b, "{sv}", "Created", g_variant_new_uint64(it->created));
                    g_variant_builder_add(&b, "{sv}", "Modified", g_variant_new_uint64(it->modified));
                }
            }
            reply = g_dbus_message_new_method_reply(req);
            g_dbus_message_set_body(reply, g_variant_new("(@a{sv})", g_variant_builder_end(&b)));
            goto done;
        }
    }

    /* org.freedesktop.Secret.Service */
    if (g_strcmp0(iface, "org.freedesktop.Secret.Service") == 0) {
        if (g_strcmp0(member, "OpenSession") == 0 && body) {
            const gchar *algo = NULL;
            GVariant *input_v = NULL;
            g_variant_get(body, "(&sv)", &algo, &input_v);

            if (g_strcmp0(algo, "plain") == 0) {
                st->next_session_id++;
                SecretSession *s = g_new0(SecretSession, 1);
                s->path = g_strdup_printf("%s%" G_GUINT64_FORMAT, SESSION_PREFIX, st->next_session_id);
                s->encrypted = FALSE;
                g_hash_table_insert(st->sessions, g_strdup(s->path), s);

                reply = g_dbus_message_new_method_reply(req);
                g_dbus_message_set_body(reply, g_variant_new("(vo)", g_variant_new_string(""), s->path));
            } else if (g_strcmp0(algo, "dh-ietf1024-sha256-aes128-cbc-pkcs7") == 0 &&
                       g_variant_is_of_type(input_v, G_VARIANT_TYPE_BYTESTRING)) {
                gsize peer_len = 0;
                const unsigned char *peer_pub = g_variant_get_fixed_array(input_v, &peer_len, 1);
                unsigned char *my_pub = NULL;
                size_t my_pub_len = 0;
                unsigned char aes_key[16];

                if (dh_exchange_and_derive_key(peer_pub, peer_len, &my_pub, &my_pub_len, aes_key)) {
                    st->next_session_id++;
                    SecretSession *s = g_new0(SecretSession, 1);
                    s->path = g_strdup_printf("%s%" G_GUINT64_FORMAT, SESSION_PREFIX, st->next_session_id);
                    s->encrypted = TRUE;
                    memcpy(s->aes_key, aes_key, sizeof(aes_key));
                    OPENSSL_cleanse(aes_key, sizeof(aes_key));
                    g_hash_table_insert(st->sessions, g_strdup(s->path), s);

                    GVariant *out_pub = g_variant_new_fixed_array(G_VARIANT_TYPE_BYTE, my_pub, my_pub_len, 1);
                    g_free(my_pub);
                    reply = g_dbus_message_new_method_reply(req);
                    g_dbus_message_set_body(reply, g_variant_new("(vo)", out_pub, s->path));
                } else {
                    reply = g_dbus_message_new_method_error(
                        req, "org.freedesktop.DBus.Error.InvalidArgs", "DH exchange failed");
                }
            } else {
                reply = g_dbus_message_new_method_error(
                    req, "org.freedesktop.DBus.Error.NotSupported", "Unsupported OpenSession algorithm");
            }
            if (input_v) g_variant_unref(input_v);
            goto done;
        } else if (g_strcmp0(member, "ReadAlias") == 0 && body) {
            const gchar *alias = NULL;
            g_variant_get(body, "(&s)", &alias);
            const gchar *out_path = (g_strcmp0(alias, "default") == 0 || g_strcmp0(alias, "login") == 0)
                                        ? COLLECTION_PATH
                                        : "/";
            reply = g_dbus_message_new_method_reply(req);
            g_dbus_message_set_body(reply, g_variant_new("(o)", out_path));
            goto done;
        } else if (g_strcmp0(member, "Unlock") == 0 && body) {
            GVariant *objs = g_variant_get_child_value(body, 0);
            reply = g_dbus_message_new_method_reply(req);
            g_dbus_message_set_body(reply, g_variant_new("(@aoo)", objs, "/"));
            goto done;
        } else if (g_strcmp0(member, "Lock") == 0 && body) {
            GVariantBuilder empty_b;
            g_variant_builder_init(&empty_b, G_VARIANT_TYPE("ao"));
            reply = g_dbus_message_new_method_reply(req);
            g_dbus_message_set_body(reply, g_variant_new("(@aoo)", g_variant_builder_end(&empty_b), "/"));
            goto done;
        } else if (g_strcmp0(member, "SearchItems") == 0 && body) {
            GVariant *dict = g_variant_get_child_value(body, 0);
            GHashTable *attrs = variant_dict_to_hash(dict);
            g_variant_unref(dict);
            GPtrArray *paths = search_matching_item_paths(st, attrs, &err);
            g_hash_table_unref(attrs);
            if (err) {
                reply = g_dbus_message_new_method_error(req, "org.freedesktop.DBus.Error.Failed", "%s", err->message);
                g_clear_error(&err);
                g_ptr_array_unref(paths);
                goto done;
            }
            GVariantBuilder unlocked_b, locked_b;
            g_variant_builder_init(&unlocked_b, G_VARIANT_TYPE("ao"));
            g_variant_builder_init(&locked_b, G_VARIANT_TYPE("ao"));
            for (guint i = 0; i < paths->len; i++) {
                g_variant_builder_add(&unlocked_b, "o", (const gchar *)g_ptr_array_index(paths, i));
            }
            g_ptr_array_unref(paths);
            reply = g_dbus_message_new_method_reply(req);
            g_dbus_message_set_body(reply, g_variant_new("(@ao@ao)",
                                                         g_variant_builder_end(&unlocked_b),
                                                         g_variant_builder_end(&locked_b)));
            goto done;
        } else if (g_strcmp0(member, "GetSecrets") == 0 && body) {
            GVariant *items_v = NULL;
            const gchar *session_path = NULL;
            g_variant_get(body, "(@ao&o)", &items_v, &session_path);
            GVariantBuilder map_b;
            g_variant_builder_init(&map_b, G_VARIANT_TYPE("a{o(oayays)}"));
            GVariantIter iter;
            const gchar *item_path = NULL;
            g_variant_iter_init(&iter, items_v);
            while (g_variant_iter_next(&iter, "&o", &item_path)) {
                CachedItem *it = g_hash_table_lookup(st->items, item_path);
                if (!it) continue;
                SecretValue *sv = lookup_item_secret(it, NULL);
                if (!sv) continue;
                gsize len = 0;
                const gchar *raw = secret_value_get(sv, &len);
                GVariant *st_tuple = build_secret_tuple(
                    st, session_path, (const unsigned char *)raw, len, secret_value_get_content_type(sv));
                secret_value_unref(sv);
                if (st_tuple) {
                    g_variant_builder_add(&map_b, "{o@(oayays)}", item_path, st_tuple);
                }
            }
            g_variant_unref(items_v);
            reply = g_dbus_message_new_method_reply(req);
            g_dbus_message_set_body(reply, g_variant_new("(@a{o(oayays)})", g_variant_builder_end(&map_b)));
            goto done;
        } else if (g_strcmp0(member, "CreateCollection") == 0) {
            reply = g_dbus_message_new_method_reply(req);
            g_dbus_message_set_body(reply, g_variant_new("(oo)", COLLECTION_PATH, "/"));
            goto done;
        }
    }

    /* org.freedesktop.Secret.Session */
    if (g_strcmp0(iface, "org.freedesktop.Secret.Session") == 0 && g_strcmp0(member, "Close") == 0) {
        g_hash_table_remove(st->sessions, path);
        reply = g_dbus_message_new_method_reply(req);
        goto done;
    }

    /* org.freedesktop.Secret.Collection */
    if (g_strcmp0(iface, "org.freedesktop.Secret.Collection") == 0) {
        if (g_strcmp0(member, "SearchItems") == 0 && body) {
            GVariant *dict = g_variant_get_child_value(body, 0);
            GHashTable *attrs = variant_dict_to_hash(dict);
            g_variant_unref(dict);
            GPtrArray *paths = search_matching_item_paths(st, attrs, &err);
            g_hash_table_unref(attrs);
            if (err) {
                reply = g_dbus_message_new_method_error(req, "org.freedesktop.DBus.Error.Failed", "%s", err->message);
                g_clear_error(&err);
                g_ptr_array_unref(paths);
                goto done;
            }
            GVariantBuilder b;
            g_variant_builder_init(&b, G_VARIANT_TYPE("ao"));
            for (guint i = 0; i < paths->len; i++) {
                g_variant_builder_add(&b, "o", (const gchar *)g_ptr_array_index(paths, i));
            }
            g_ptr_array_unref(paths);
            reply = g_dbus_message_new_method_reply(req);
            g_dbus_message_set_body(reply, g_variant_new("(@ao)", g_variant_builder_end(&b)));
            goto done;
        } else if (g_strcmp0(member, "CreateItem") == 0 && body) {
            GVariant *props = g_variant_get_child_value(body, 0);
            GVariant *secret_v = g_variant_get_child_value(body, 1);

            const gchar *label = "Secret";
            GHashTable *raw_attrs = g_hash_table_new_full(g_str_hash, g_str_equal, g_free, g_free);
            GVariantIter piter;
            const gchar *pkey = NULL;
            GVariant *pval = NULL;
            g_variant_iter_init(&piter, props);
            while (g_variant_iter_next(&piter, "{&sv}", &pkey, &pval)) {
                if (g_strcmp0(pkey, "org.freedesktop.Secret.Item.Label") == 0 &&
                    g_variant_is_of_type(pval, G_VARIANT_TYPE_STRING)) {
                    label = g_variant_get_string(pval, NULL);
                } else if (g_strcmp0(pkey, "org.freedesktop.Secret.Item.Attributes") == 0 &&
                           g_variant_is_of_type(pval, G_VARIANT_TYPE("a{ss}"))) {
                    g_hash_table_unref(raw_attrs);
                    raw_attrs = variant_dict_to_hash(pval);
                }
                g_variant_unref(pval);
            }

            gchar *schema_name = NULL;
            GHashTable *clean_attrs = clean_attrs_for_libsecret(raw_attrs, &schema_name);
            g_hash_table_unref(raw_attrs);

            unsigned char *plain = NULL;
            size_t plain_len = 0;
            gchar *ctype = NULL;
            gboolean unpacked = unpack_secret_tuple(st, secret_v, &plain, &plain_len, &ctype);
            g_variant_unref(secret_v);

            if (!unpacked) {
                g_variant_unref(props);
                g_hash_table_unref(clean_attrs);
                g_free(schema_name);
                reply = g_dbus_message_new_method_error(
                    req, "org.freedesktop.DBus.Error.InvalidArgs", "Failed to decrypt secret payload");
                goto done;
            }

            gboolean stored = store_secret_in_libsecret(
                schema_name, clean_attrs, label, plain, plain_len, ctype, &err);
            OPENSSL_cleanse(plain, plain_len);
            g_free(plain);
            g_free(ctype);

            if (!stored) {
                reply = g_dbus_message_new_method_error(
                    req, "org.freedesktop.DBus.Error.Failed", "%s",
                    err ? err->message : "libsecret store failed");
                g_clear_error(&err);
                g_variant_unref(props);
                g_hash_table_unref(clean_attrs);
                g_free(schema_name);
                goto done;
            }

            /* Register or update cached item */
            const gchar *item_path = NULL;
            GHashTableIter iiter;
            gpointer ik, iv;
            g_hash_table_iter_init(&iiter, st->items);
            while (g_hash_table_iter_next(&iiter, &ik, &iv)) {
                CachedItem *existing = (CachedItem *)iv;
                if (attrs_equal(existing->attributes, clean_attrs)) {
                    g_free(existing->label);
                    existing->label = g_strdup(label);
                    g_free(existing->schema_name);
                    existing->schema_name = schema_name;
                    existing->modified = (guint64)g_get_real_time() / 1000000;
                    item_path = existing->path;
                    g_hash_table_unref(clean_attrs);
                    break;
                }
            }
            if (!item_path) {
                st->next_item_id++;
                CachedItem *it = g_new0(CachedItem, 1);
                it->path = g_strdup_printf("%s%" G_GUINT64_FORMAT, ITEM_PREFIX, st->next_item_id);
                it->label = g_strdup(label);
                it->attributes = clean_attrs;
                it->schema_name = schema_name;
                it->created = (guint64)g_get_real_time() / 1000000;
                it->modified = it->created;
                g_hash_table_insert(st->items, g_strdup(it->path), it);
                item_path = it->path;
            }
            g_variant_unref(props);

            reply = g_dbus_message_new_method_reply(req);
            g_dbus_message_set_body(reply, g_variant_new("(oo)", item_path, "/"));
            goto done;
        }
    }

    /* org.freedesktop.Secret.Item */
    if (g_strcmp0(iface, "org.freedesktop.Secret.Item") == 0) {
        CachedItem *it = g_hash_table_lookup(st->items, path);
        if (!it) {
            reply = g_dbus_message_new_method_error(
                req, "org.freedesktop.Secret.Error.NoSuchObject", "No such item");
            goto done;
        }
        if (g_strcmp0(member, "GetSecret") == 0 && body) {
            const gchar *session_path = NULL;
            g_variant_get(body, "(&o)", &session_path);
            SecretValue *sv = lookup_item_secret(it, &err);
            if (!sv) {
                reply = g_dbus_message_new_method_error(
                    req, "org.freedesktop.Secret.Error.NoSuchObject", "%s",
                    err ? err->message : "Secret not found");
                g_clear_error(&err);
                goto done;
            }
            gsize len = 0;
            const gchar *raw = secret_value_get(sv, &len);
            GVariant *st_tuple = build_secret_tuple(
                st, session_path, (const unsigned char *)raw, len, secret_value_get_content_type(sv));
            secret_value_unref(sv);
            if (!st_tuple) {
                reply = g_dbus_message_new_method_error(
                    req, "org.freedesktop.DBus.Error.Failed", "Failed to encrypt secret");
                goto done;
            }
            reply = g_dbus_message_new_method_reply(req);
            g_dbus_message_set_body(reply, g_variant_new("(@(oayays))", st_tuple));
            goto done;
        } else if (g_strcmp0(member, "SetSecret") == 0 && body) {
            GVariant *secret_v = g_variant_get_child_value(body, 0);
            unsigned char *plain = NULL;
            size_t plain_len = 0;
            gchar *ctype = NULL;
            gboolean unpacked = unpack_secret_tuple(st, secret_v, &plain, &plain_len, &ctype);
            g_variant_unref(secret_v);
            if (!unpacked) {
                reply = g_dbus_message_new_method_error(
                    req, "org.freedesktop.DBus.Error.InvalidArgs", "Failed to decrypt secret");
                goto done;
            }
            gboolean stored = store_secret_in_libsecret(
                it->schema_name, it->attributes, it->label, plain, plain_len, ctype, &err);
            OPENSSL_cleanse(plain, plain_len);
            g_free(plain);
            g_free(ctype);
            if (!stored) {
                reply = g_dbus_message_new_method_error(
                    req, "org.freedesktop.DBus.Error.Failed", "%s",
                    err ? err->message : "Failed to update secret");
                g_clear_error(&err);
                goto done;
            }
            it->modified = (guint64)g_get_real_time() / 1000000;
            reply = g_dbus_message_new_method_reply(req);
            goto done;
        } else if (g_strcmp0(member, "Delete") == 0) {
            SecretSchema *schema = build_dynamic_schema(it->schema_name, it->attributes);
            secret_password_clearv_sync(schema, it->attributes, NULL, NULL);
            free_dynamic_schema(schema);
            g_hash_table_remove(st->items, path);
            reply = g_dbus_message_new_method_reply(req);
            g_dbus_message_set_body(reply, g_variant_new("(o)", "/"));
            goto done;
        }
    }

    reply = g_dbus_message_new_method_error(
        req, "org.freedesktop.DBus.Error.UnknownMethod",
        "Unknown method %s.%s on %s", iface ? iface : "", member ? member : "", path ? path : "");

done:
    if (reply && !g_dbus_message_get_sender(reply)) {
        g_dbus_message_set_sender(reply, VIRTUAL_BUS_NAME);
    }
    g_mutex_unlock(&st->lock);
    return reply;
}

/* ---------- Low-level D-Bus Unix Socket Proxy with SCM_RIGHTS FD Forwarding ---------- */

static gboolean send_all_with_fds(GSocket *sock,
                                  const guint8 *data,
                                  gsize len,
                                  GUnixFDList *fd_list) {
    gsize off = 0;
    GSocketControlMessage *cmsg = NULL;
    if (fd_list && g_unix_fd_list_get_length(fd_list) > 0) {
        cmsg = g_unix_fd_message_new_with_fd_list(fd_list);
    }
    while (off < len) {
        GOutputVector vec = { .buffer = data + off, .size = len - off };
        GSocketControlMessage *msgs[1] = { cmsg };
        gssize n = g_socket_send_message(
            sock, NULL, &vec, 1,
            cmsg ? msgs : NULL, cmsg ? 1 : 0,
            0, NULL, NULL);
        if (n <= 0) {
            if (cmsg) g_object_unref(cmsg);
            return FALSE;
        }
        if (cmsg) {
            g_object_unref(cmsg);
            cmsg = NULL;
        }
        off += (gsize)n;
    }
    return TRUE;
}

static gboolean send_dbus_message(GSocket *sock, GDBusMessage *msg, GUnixFDList *fds) {
    gsize blob_len = 0;
    guchar *blob = g_dbus_message_to_blob(msg, &blob_len, G_DBUS_CAPABILITY_FLAGS_UNIX_FD_PASSING, NULL);
    if (!blob) return FALSE;
    gboolean ok = send_all_with_fds(sock, blob, blob_len, fds);
    g_free(blob);
    return ok;
}

static gboolean parse_unix_dbus_address(const gchar *addr, gchar **out_path, gboolean *out_abstract) {
    if (!addr || !g_str_has_prefix(addr, "unix:")) return FALSE;
    const gchar *p = addr + 5;
    gchar **parts = g_strsplit(p, ",", -1);
    gboolean found = FALSE;
    for (int i = 0; parts[i] != NULL; i++) {
        if (g_str_has_prefix(parts[i], "path=")) {
            *out_path = g_uri_unescape_string(parts[i] + 5, NULL);
            *out_abstract = FALSE;
            found = TRUE;
            break;
        } else if (g_str_has_prefix(parts[i], "abstract=")) {
            *out_path = g_uri_unescape_string(parts[i] + 9, NULL);
            *out_abstract = TRUE;
            found = TRUE;
            break;
        }
    }
    g_strfreev(parts);
    return found;
}

typedef struct {
    GSocket *client;
    gchar *upstream_addr;
    BridgeState *state;
} ConnArgs;

static gboolean recv_chunk_with_fds(GSocket *sock,
                                    GByteArray *buf,
                                    GUnixFDList **inout_fds) {
    guint8 tmp[16384];
    GInputVector vec = { .buffer = tmp, .size = sizeof(tmp) };
    GSocketControlMessage **cmsgs = NULL;
    gint num_cmsgs = 0;
    gint flags = 0;
    gssize n = g_socket_receive_message(
        sock, NULL, &vec, 1, &cmsgs, &num_cmsgs, &flags, NULL, NULL);
    if (n <= 0) {
        for (int i = 0; i < num_cmsgs; i++) g_object_unref(cmsgs[i]);
        g_free(cmsgs);
        return FALSE;
    }
    g_byte_array_append(buf, tmp, (guint)n);
    for (int i = 0; i < num_cmsgs; i++) {
        if (G_IS_UNIX_FD_MESSAGE(cmsgs[i])) {
            GUnixFDList *got = g_unix_fd_message_get_fd_list(G_UNIX_FD_MESSAGE(cmsgs[i]));
            if (got && g_unix_fd_list_get_length(got) > 0) {
                if (!*inout_fds) *inout_fds = g_unix_fd_list_new();
                gint len = g_unix_fd_list_get_length(got);
                for (gint j = 0; j < len; j++) {
                    gint fd = g_unix_fd_list_get(got, j, NULL);
                    if (fd >= 0) {
                        g_unix_fd_list_append(*inout_fds, fd, NULL);
                        close(fd);
                    }
                }
            }
        }
        g_object_unref(cmsgs[i]);
    }
    g_free(cmsgs);
    return TRUE;
}

static gpointer connection_thread(gpointer data) {
    ConnArgs *args = (ConnArgs *)data;
    GSocket *client = args->client;
    GSocket *upstream = NULL;
    gchar *up_path = NULL;
    gboolean up_abstract = FALSE;

    if (!parse_unix_dbus_address(args->upstream_addr, &up_path, &up_abstract)) {
        goto cleanup;
    }

    upstream = g_socket_new(G_SOCKET_FAMILY_UNIX, G_SOCKET_TYPE_STREAM, G_SOCKET_PROTOCOL_DEFAULT, NULL);
    if (!upstream) goto cleanup;

    GSocketAddress *up_sockaddr = up_abstract
        ? g_unix_socket_address_new_with_type(up_path, -1, G_UNIX_SOCKET_ADDRESS_ABSTRACT)
        : g_unix_socket_address_new(up_path);
    gboolean connected = g_socket_connect(upstream, up_sockaddr, NULL, NULL);
    g_object_unref(up_sockaddr);
    if (!connected) goto cleanup;

    GByteArray *c2u = g_byte_array_new();
    GByteArray *u2c = g_byte_array_new();
    GUnixFDList *c2u_fds = NULL;
    GUnixFDList *u2c_fds = NULL;
    gboolean auth_done = FALSE;
    guint32 local_reply_serial = 1000000000u;

    struct pollfd pfds[2];
    pfds[0].fd = g_socket_get_fd(client);
    pfds[0].events = POLLIN;
    pfds[1].fd = g_socket_get_fd(upstream);
    pfds[1].events = POLLIN;

    while (!g_shutdown) {
        int pr = poll(pfds, 2, 500);
        if (pr < 0) {
            if (errno == EINTR) continue;
            break;
        }
        if (pr == 0) continue;

        /* Client -> Upstream */
        if (pfds[0].revents & (POLLIN | POLLHUP | POLLERR)) {
            if (!recv_chunk_with_fds(client, c2u, &c2u_fds)) break;

            if (!auth_done) {
                /* Scan for BEGIN\r\n in client SASL handshake */
                const guint8 *begin = memmem(c2u->data, c2u->len, "BEGIN\r\n", 7);
                if (begin) {
                    gsize auth_len = (gsize)((begin - c2u->data) + 7);
                    if (!send_all_with_fds(upstream, c2u->data, auth_len, NULL)) break;
                    g_byte_array_remove_range(c2u, 0, (guint)auth_len);
                    auth_done = TRUE;
                } else {
                    if (!send_all_with_fds(upstream, c2u->data, c2u->len, NULL)) break;
                    g_byte_array_set_size(c2u, 0);
                }
            }

            if (auth_done) {
                while (c2u->len >= 16) {
                    gssize needed = g_dbus_message_bytes_needed(c2u->data, c2u->len, NULL);
                    if (needed < 0 || needed > MAX_DBUS_MSG_BYTES) goto loop_end;
                    if ((gsize)needed > c2u->len) break;

                    GError *perr = NULL;
                    GDBusMessage *msg = g_dbus_message_new_from_blob(
                        c2u->data, (gsize)needed, G_DBUS_CAPABILITY_FLAGS_UNIX_FD_PASSING, &perr);
                    g_clear_error(&perr);

                    gboolean handled = FALSE;
                    if (msg && g_dbus_message_get_message_type(msg) == G_DBUS_MESSAGE_TYPE_METHOD_CALL) {
                        GDBusMessage *local_reply = handle_local_dbus_call(args->state, msg);
                        if (local_reply) {
                            g_dbus_message_set_serial(local_reply, ++local_reply_serial);
                            gboolean sent = send_dbus_message(client, local_reply, NULL);
                            g_object_unref(local_reply);
                            handled = TRUE;
                            if (!sent) {
                                g_object_unref(msg);
                                goto loop_end;
                            }
                        }
                    }

                    if (!handled) {
                        if (!send_all_with_fds(upstream, c2u->data, (gsize)needed, c2u_fds)) {
                            if (msg) g_object_unref(msg);
                            goto loop_end;
                        }
                    }
                    g_clear_object(&c2u_fds);
                    if (msg) g_object_unref(msg);
                    g_byte_array_remove_range(c2u, 0, (guint)needed);
                }
            }
        }

        /* Upstream -> Client (pass through verbatim with SCM_RIGHTS FDs) */
        if (pfds[1].revents & (POLLIN | POLLHUP | POLLERR)) {
            if (!recv_chunk_with_fds(upstream, u2c, &u2c_fds)) break;
            if (!send_all_with_fds(client, u2c->data, u2c->len, u2c_fds)) break;
            g_byte_array_set_size(u2c, 0);
            g_clear_object(&u2c_fds);
        }
    }

loop_end:
    g_clear_object(&c2u_fds);
    g_clear_object(&u2c_fds);
    g_byte_array_unref(c2u);
    g_byte_array_unref(u2c);

cleanup:
    g_free(up_path);
    if (upstream) {
        g_socket_close(upstream, NULL);
        g_object_unref(upstream);
    }
    g_socket_close(client, NULL);
    g_object_unref(client);
    g_free(args->upstream_addr);
    g_free(args);
    return NULL;
}

int main(int argc, char **argv) {
    const gchar *socket_path = NULL;
    int ready_fd = -1;

    for (int i = 1; i < argc; i++) {
        if (g_strcmp0(argv[i], "--socket") == 0 && i + 1 < argc) {
            socket_path = argv[++i];
        } else if (g_strcmp0(argv[i], "--ready-fd") == 0 && i + 1 < argc) {
            ready_fd = atoi(argv[++i]);
        }
    }

    const gchar *upstream_addr = g_getenv("DBUS_SESSION_BUS_ADDRESS");
    if (!socket_path || !socket_path[0] || !upstream_addr || !upstream_addr[0]) {
        fprintf(stderr, "secret-portal-bridge: --socket and DBUS_SESSION_BUS_ADDRESS are required\n");
        return 1;
    }

    /* Exit automatically when the parent app process terminates */
    prctl(PR_SET_PDEATHSIG, SIGTERM);
    signal(SIGTERM, on_signal);
    signal(SIGINT, on_signal);
    signal(SIGPIPE, SIG_IGN);

    unlink(socket_path);
    GSocket *server = g_socket_new(G_SOCKET_FAMILY_UNIX, G_SOCKET_TYPE_STREAM, G_SOCKET_PROTOCOL_DEFAULT, NULL);
    if (!server) {
        fprintf(stderr, "secret-portal-bridge: failed to create socket\n");
        return 1;
    }
    GSocketAddress *bind_addr = g_unix_socket_address_new(socket_path);
    GError *err = NULL;
    if (!g_socket_bind(server, bind_addr, TRUE, &err) || !g_socket_listen(server, &err)) {
        fprintf(stderr, "secret-portal-bridge: bind/listen failed: %s\n", err ? err->message : "unknown");
        g_clear_error(&err);
        g_object_unref(bind_addr);
        g_object_unref(server);
        return 1;
    }
    g_object_unref(bind_addr);
    chmod(socket_path, 0600);

    if (ready_fd >= 0) {
        const char ok_byte = '1';
        ssize_t wr = write(ready_fd, &ok_byte, 1);
        (void)wr;
        close(ready_fd);
    }

    BridgeState state;
    g_mutex_init(&state.lock);
    state.sessions = g_hash_table_new_full(g_str_hash, g_str_equal, g_free, secret_session_free);
    state.items = g_hash_table_new_full(g_str_hash, g_str_equal, g_free, cached_item_free);
    state.next_session_id = 0;
    state.next_item_id = 0;

    struct pollfd spfd = { .fd = g_socket_get_fd(server), .events = POLLIN };
    while (!g_shutdown) {
        int pr = poll(&spfd, 1, 500);
        if (pr < 0) {
            if (errno == EINTR) continue;
            break;
        }
        if (pr == 0) continue;
        if (spfd.revents & POLLIN) {
            GSocket *client = g_socket_accept(server, NULL, NULL);
            if (!client) continue;
            ConnArgs *cargs = g_new0(ConnArgs, 1);
            cargs->client = client;
            cargs->upstream_addr = g_strdup(upstream_addr);
            cargs->state = &state;
            GThread *t = g_thread_new("secret-bridge-conn", connection_thread, cargs);
            if (t) g_thread_unref(t);
        }
    }

    g_socket_close(server, NULL);
    g_object_unref(server);
    unlink(socket_path);
    g_hash_table_unref(state.sessions);
    g_hash_table_unref(state.items);
    g_mutex_clear(&state.lock);
    return 0;
}
