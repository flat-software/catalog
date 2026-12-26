/* Minimal ABI-stable Node-API (N-API v1) no-op stub for Bugsnag Electron native bindings on aarch64. */
#include <stddef.h>
#include <stdint.h>

typedef struct napi_env__* napi_env;
typedef struct napi_value__* napi_value;
typedef struct napi_callback_info__* napi_callback_info;
typedef int napi_status;
typedef napi_value (*napi_callback)(napi_env env, napi_callback_info info);

typedef struct {
  int nm_version;
  unsigned int nm_flags;
  const char* nm_filename;
  napi_value (*nm_register_func)(napi_env env, napi_value exports);
  const char* nm_modname;
  void* nm_priv;
  void* reserved[4];
} napi_module;

extern void napi_module_register(napi_module* mod);
extern napi_status napi_get_undefined(napi_env env, napi_value* result);
extern napi_status napi_create_function(napi_env env, const char* utf8name, size_t length, napi_callback cb, void* data, napi_value* result);
extern napi_status napi_set_named_property(napi_env env, napi_value object, const char* utf8name, napi_value value);

static napi_value noop_cb(napi_env env, napi_callback_info info) {
  (void)info;
  napi_value undef = NULL;
  napi_get_undefined(env, &undef);
  return undef;
}

static void add_noop(napi_env env, napi_value exports, const char* name) {
  napi_value fn = NULL;
  if (napi_create_function(env, name, (size_t)-1, noop_cb, NULL, &fn) == 0 && fn != NULL) {
    napi_set_named_property(env, exports, name, fn);
  }
}

static napi_value init_module(napi_env env, napi_value exports) {
  static const char* methods[] = {
    /* @bugsnag/plugin-electron-app */
    "getPackageVersion",
    "getBundleVersion",
    /* @bugsnag/plugin-electron-client-state-persistence */
    "install",
    "updateMetadata",
    "updateFeatureFlags",
    "leaveBreadcrumb",
    "updateContext",
    "updateGroupingDiscriminator",
    "updateUser",
    "persistState",
    "setApp",
    "setDevice",
    "setSession",
    "setLastRunInfo",
    "persistLastRunInfo",
    "uninstall",
    NULL
  };
  for (size_t i = 0; methods[i] != NULL; ++i) {
    add_noop(env, exports, methods[i]);
  }
  return exports;
}

static napi_module stub_module = {
  1,
  0,
  __FILE__,
  init_module,
  "bugsnag_stub",
  NULL,
  { NULL, NULL, NULL, NULL }
};

__attribute__((constructor))
static void register_stub_module(void) {
  napi_module_register(&stub_module);
}
