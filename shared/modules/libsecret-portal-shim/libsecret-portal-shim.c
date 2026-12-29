/*
 * Flatport libsecret-portal-shim
 *
 * Routes legacy low-level libsecret calls (secret_service_search_sync and
 * SecretItem accessors used by Chromium/Electron/CEF/libsecret clients) to
 * libsecret's built-in SecretFileBackend backed by org.freedesktop.portal.Secret
 * whenever running inside a Flatpak sandbox (/.flatpak-info present).
 *
 * This eliminates the need for --talk-name=org.freedesktop.secrets on the
 * host session bus, isolating each app's secrets to its own portal-derived key.
 */

#define _GNU_SOURCE
#include <dlfcn.h>
#include <unistd.h>
#include <libsecret/secret.h>

static gboolean in_flatpak_sandbox(void) {
    static gint cached = -1;
    if (cached < 0) {
        cached = (access("/.flatpak-info", F_OK) == 0) ? 1 : 0;
    }
    return cached == 1;
}

typedef GList *(*search_sync_fn)(SecretService *, const SecretSchema *, GHashTable *,
                                 SecretSearchFlags, GCancellable *, GError **);
typedef SecretValue *(*item_get_secret_fn)(SecretItem *);
typedef gboolean (*item_load_secret_sync_fn)(SecretItem *, GCancellable *, GError **);
typedef GHashTable *(*item_get_attributes_fn)(SecretItem *);
typedef gchar *(*item_get_label_fn)(SecretItem *);
typedef gboolean (*item_delete_sync_fn)(SecretItem *, GCancellable *, GError **);

GList *secret_service_search_sync(SecretService *service,
                                  const SecretSchema *schema,
                                  GHashTable *attributes,
                                  SecretSearchFlags flags,
                                  GCancellable *cancellable,
                                  GError **error) {
    if (in_flatpak_sandbox() && service == NULL) {
        return secret_password_searchv_sync(schema, attributes, flags, cancellable, error);
    }
    search_sync_fn real_fn = (search_sync_fn)dlsym(RTLD_NEXT, "secret_service_search_sync");
    if (!real_fn) {
        g_set_error(error, G_IO_ERROR, G_IO_ERROR_NOT_SUPPORTED,
                    "secret_service_search_sync unavailable");
        return NULL;
    }
    return real_fn(service, schema, attributes, flags, cancellable, error);
}

SecretValue *secret_item_get_secret(SecretItem *self) {
    if (self != NULL && !SECRET_IS_ITEM(self) && SECRET_IS_RETRIEVABLE(self)) {
        return secret_retrievable_retrieve_secret_sync(SECRET_RETRIEVABLE(self), NULL, NULL);
    }
    item_get_secret_fn real_fn = (item_get_secret_fn)dlsym(RTLD_NEXT, "secret_item_get_secret");
    return real_fn ? real_fn(self) : NULL;
}

gboolean secret_item_load_secret_sync(SecretItem *self,
                                      GCancellable *cancellable,
                                      GError **error) {
    if (self != NULL && !SECRET_IS_ITEM(self) && SECRET_IS_RETRIEVABLE(self)) {
        SecretValue *val = secret_retrievable_retrieve_secret_sync(
            SECRET_RETRIEVABLE(self), cancellable, error);
        if (!val) {
            return FALSE;
        }
        secret_value_unref(val);
        return TRUE;
    }
    item_load_secret_sync_fn real_fn =
        (item_load_secret_sync_fn)dlsym(RTLD_NEXT, "secret_item_load_secret_sync");
    return real_fn ? real_fn(self, cancellable, error) : FALSE;
}

GHashTable *secret_item_get_attributes(SecretItem *self) {
    if (self != NULL && !SECRET_IS_ITEM(self) && SECRET_IS_RETRIEVABLE(self)) {
        return secret_retrievable_get_attributes(SECRET_RETRIEVABLE(self));
    }
    item_get_attributes_fn real_fn =
        (item_get_attributes_fn)dlsym(RTLD_NEXT, "secret_item_get_attributes");
    return real_fn ? real_fn(self) : NULL;
}

gchar *secret_item_get_label(SecretItem *self) {
    if (self != NULL && !SECRET_IS_ITEM(self) && SECRET_IS_RETRIEVABLE(self)) {
        return secret_retrievable_get_label(SECRET_RETRIEVABLE(self));
    }
    item_get_label_fn real_fn = (item_get_label_fn)dlsym(RTLD_NEXT, "secret_item_get_label");
    return real_fn ? real_fn(self) : NULL;
}

gboolean secret_item_delete_sync(SecretItem *self,
                                 GCancellable *cancellable,
                                 GError **error) {
    if (self != NULL && !SECRET_IS_ITEM(self) && SECRET_IS_RETRIEVABLE(self)) {
        GHashTable *attrs = secret_retrievable_get_attributes(SECRET_RETRIEVABLE(self));
        if (!attrs) {
            return FALSE;
        }
        gboolean ok = secret_password_clearv_sync(NULL, attrs, cancellable, error);
        g_hash_table_unref(attrs);
        return ok;
    }
    item_delete_sync_fn real_fn = (item_delete_sync_fn)dlsym(RTLD_NEXT, "secret_item_delete_sync");
    return real_fn ? real_fn(self, cancellable, error) : FALSE;
}
