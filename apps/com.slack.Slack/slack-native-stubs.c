/*
 * Minimal ABI-stable Node-API (N-API v1) native addon shims for Slack Desktop
 * on Linux aarch64.
 *
 * Forensic audit of Slack Desktop 4.53.304 (x86_64) confirmed that:
 *   - slackdesktoputils.node links only libc/libstdc++ and implements zero
 *     Linux OS calls (all methods throw/reject "Method not implemented",
 *     accelerator hooks report unsupported on Linux, and huddles uses
 *     WindowBorderPanelMock).
 *   - file_handler_info.node has a 1-instruction no-op GetFileHandlerInfo on
 *     Linux and always returns { handlerPath: null, friendlyName: null }.
 *   - electron_native_auth.node always returns false from
 *     AuthRequest.isAvailable() and throws on construction.
 *   - keymapping.node (@tinyspeck/native-keymap) only queries X11 via
 *     XOpenDisplay(NULL), which fails under native Wayland (Slack Flatpak only
 *     grants --socket=wayland).
 *   - cf-prefs.node, registry.node, focusassist.node, notificationstate.node
 *     are empty macOS/Windows stubs on Linux.
 *
 * Compile with -DSTUB_TARGET=<1..5>:
 *   1 = slackdesktoputils.node
 *   2 = file_handler_info.node
 *   3 = electron_native_auth.node
 *   4 = keymapping.node
 *   5 = empty.node (cf-prefs, registry, focusassist, notificationstate)
 */

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

typedef struct napi_env__* napi_env;
typedef struct napi_value__* napi_value;
typedef struct napi_callback_info__* napi_callback_info;
typedef struct napi_deferred__* napi_deferred;
typedef int napi_status;

typedef enum {
  napi_undefined = 0,
  napi_null = 1,
  napi_boolean = 2,
  napi_number = 3,
  napi_string = 4
} napi_valuetype;

typedef enum {
  napi_default = 0,
  napi_writable = 1 << 0,
  napi_enumerable = 1 << 1,
  napi_configurable = 1 << 2,
  napi_static = 1 << 10,
  napi_default_method = napi_writable | napi_configurable,
  napi_default_jsproperty = napi_writable | napi_enumerable | napi_configurable
} napi_property_attributes;

typedef napi_value (*napi_callback)(napi_env env, napi_callback_info info);

typedef struct {
  const char* utf8name;
  napi_value name;
  napi_callback method;
  napi_callback getter;
  napi_callback setter;
  napi_value value;
  napi_property_attributes attributes;
  void* data;
} napi_property_descriptor;

typedef struct {
  int nm_version;
  unsigned int nm_flags;
  const char* nm_filename;
  napi_value (*nm_register_func)(napi_env env, napi_value exports);
  const char* nm_modname;
  void* nm_priv;
  void* reserved[4];
} napi_module;

#define NAPI_AUTO_LENGTH ((size_t)-1)

extern void napi_module_register(napi_module* mod);
extern napi_status napi_get_undefined(napi_env env, napi_value* result);
extern napi_status napi_get_null(napi_env env, napi_value* result);
extern napi_status napi_get_boolean(napi_env env, bool value, napi_value* result);
extern napi_status napi_create_object(napi_env env, napi_value* result);
extern napi_status napi_create_int32(napi_env env, int32_t value, napi_value* result);
extern napi_status napi_create_double(napi_env env, double value, napi_value* result);
extern napi_status napi_create_string_utf8(napi_env env, const char* str, size_t length, napi_value* result);
extern napi_status napi_create_function(napi_env env, const char* utf8name, size_t length, napi_callback cb, void* data, napi_value* result);
extern napi_status napi_set_named_property(napi_env env, napi_value object, const char* utf8name, napi_value value);
extern napi_status napi_get_named_property(napi_env env, napi_value object, const char* utf8name, napi_value* result);
extern napi_status napi_create_error(napi_env env, napi_value code, napi_value msg, napi_value* result);
extern napi_status napi_throw_error(napi_env env, const char* code, const char* msg);
extern napi_status napi_throw_type_error(napi_env env, const char* code, const char* msg);
extern napi_status napi_create_promise(napi_env env, napi_deferred* deferred, napi_value* promise);
extern napi_status napi_reject_deferred(napi_env env, napi_deferred deferred, napi_value rejection);
extern napi_status napi_get_cb_info(napi_env env, napi_callback_info cbinfo, size_t* argc, napi_value* argv, napi_value* this_arg, void** data);
extern napi_status napi_typeof(napi_env env, napi_value value, napi_valuetype* result);
extern napi_status napi_define_class(napi_env env, const char* utf8name, size_t length, napi_callback constructor, void* data, size_t property_count, const napi_property_descriptor* properties, napi_value* result);

__attribute__((unused)) static napi_value get_undef(napi_env env) {
  napi_value v = NULL;
  napi_get_undefined(env, &v);
  return v;
}

__attribute__((unused)) static napi_value get_null_val(napi_env env) {
  napi_value v = NULL;
  napi_get_null(env, &v);
  return v;
}

__attribute__((unused)) static napi_value get_bool_val(napi_env env, bool b) {
  napi_value v = NULL;
  napi_get_boolean(env, b, &v);
  return v;
}

__attribute__((unused)) static void set_fn(napi_env env, napi_value obj, const char* name, napi_callback cb) {
  napi_value fn = NULL;
  if (napi_create_function(env, name, NAPI_AUTO_LENGTH, cb, NULL, &fn) == 0 && fn != NULL) {
    napi_set_named_property(env, obj, name, fn);
  }
}

__attribute__((unused)) static napi_value cb_noop_undef(napi_env env, napi_callback_info info) {
  (void)info;
  return get_undef(env);
}

__attribute__((unused)) static napi_value cb_return_false(napi_env env, napi_callback_info info) {
  (void)info;
  return get_bool_val(env, false);
}

/* ============================================================================
 * Target 1: @tinyspeck/slack-desktop-utils (slackdesktoputils.node)
 * ============================================================================ */
#if STUB_TARGET == 1

static napi_value cb_method_not_implemented(napi_env env, napi_callback_info info) {
  (void)info;
  napi_throw_error(env, NULL, "Method not implemented");
  return NULL;
}

static napi_value cb_async_method_not_implemented(napi_env env, napi_callback_info info) {
  (void)info;
  napi_deferred deferred = NULL;
  napi_value promise = NULL;
  if (napi_create_promise(env, &deferred, &promise) != 0) {
    return NULL;
  }
  napi_value msg = NULL;
  napi_value err = NULL;
  napi_create_string_utf8(env, "Method not implemented", NAPI_AUTO_LENGTH, &msg);
  napi_create_error(env, NULL, msg, &err);
  napi_reject_deferred(env, deferred, err);
  return promise;
}

static napi_value cb_register_double_press(napi_env env, napi_callback_info info) {
  (void)info;
  napi_throw_error(env, NULL, "Double-press shortcuts are not supported on Linux");
  return NULL;
}

static napi_value cb_register_combo(napi_env env, napi_callback_info info) {
  (void)info;
  napi_throw_error(env, NULL, "Global key hook is not supported on Linux");
  return NULL;
}

static napi_value cb_check_accessibility(napi_env env, napi_callback_info info) {
  (void)info;
  napi_value obj = NULL;
  napi_create_object(env, &obj);
  napi_set_named_property(env, obj, "granted", get_bool_val(env, false));
  napi_set_named_property(env, obj, "canPrompt", get_bool_val(env, false));
  return obj;
}

static napi_value cb_get_combo_tap_stats(napi_env env, napi_callback_info info) {
  (void)info;
  napi_value obj = NULL;
  napi_value buckets = NULL;
  napi_value zero = NULL;
  napi_create_object(env, &obj);
  napi_create_object(env, &buckets);
  napi_create_double(env, 0.0, &zero);

  napi_set_named_property(env, obj, "eventCount", zero);
  napi_set_named_property(env, obj, "tapDisabledCount", zero);
  napi_set_named_property(env, obj, "tapDisabledByUserInputCount", zero);
  napi_set_named_property(env, obj, "callbackMaxUs", zero);
  napi_set_named_property(env, obj, "callbackTotalUs", zero);
  napi_set_named_property(env, obj, "queueDelayMaxUs", zero);

  napi_set_named_property(env, buckets, "lt100", zero);
  napi_set_named_property(env, buckets, "lt250", zero);
  napi_set_named_property(env, buckets, "lt500", zero);
  napi_set_named_property(env, buckets, "lt1000", zero);
  napi_set_named_property(env, buckets, "lt2000", zero);
  napi_set_named_property(env, buckets, "lt5000", zero);
  napi_set_named_property(env, buckets, "gte5000", zero);
  napi_set_named_property(env, obj, "callbackBuckets", buckets);
  return obj;
}

static napi_value cb_return_zero(napi_env env, napi_callback_info info) {
  (void)info;
  napi_value zero = NULL;
  napi_create_double(env, 0.0, &zero);
  return zero;
}

static napi_value wbp_ctor(napi_env env, napi_callback_info info) {
  size_t argc = 2;
  napi_value argv[2] = { NULL, NULL };
  napi_value this_arg = NULL;
  napi_get_cb_info(env, info, &argc, argv, &this_arg, NULL);

  napi_value empty_str = NULL;
  napi_value default_interval = NULL;
  napi_value default_width = NULL;
  napi_value default_color = NULL;
  napi_create_string_utf8(env, "", 0, &empty_str);
  napi_create_int32(env, 100, &default_interval);
  napi_create_double(env, 0.0, &default_width);
  napi_create_object(env, &default_color);

  napi_set_named_property(env, this_arg, "_windowNumber", (argc >= 1 && argv[0]) ? argv[0] : empty_str);
  napi_set_named_property(env, this_arg, "_timerIntervalMs", (argc >= 2 && argv[1]) ? argv[1] : default_interval);
  napi_set_named_property(env, this_arg, "_borderWidth", default_width);
  napi_set_named_property(env, this_arg, "_borderColor", default_color);
  return this_arg;
}

static napi_value wbp_get_prop(napi_env env, napi_callback_info info, const char* key) {
  napi_value this_arg = NULL;
  napi_value val = NULL;
  napi_get_cb_info(env, info, NULL, NULL, &this_arg, NULL);
  napi_get_named_property(env, this_arg, key, &val);
  return val;
}

static napi_value wbp_set_prop(napi_env env, napi_callback_info info, const char* key) {
  size_t argc = 1;
  napi_value argv[1] = { NULL };
  napi_value this_arg = NULL;
  napi_get_cb_info(env, info, &argc, argv, &this_arg, NULL);
  if (argc >= 1 && argv[0] != NULL) {
    napi_set_named_property(env, this_arg, key, argv[0]);
  }
  return get_undef(env);
}

static napi_value wbp_get_timer(napi_env env, napi_callback_info info) { return wbp_get_prop(env, info, "_timerIntervalMs"); }
static napi_value wbp_set_timer(napi_env env, napi_callback_info info) { return wbp_set_prop(env, info, "_timerIntervalMs"); }
static napi_value wbp_get_winnum(napi_env env, napi_callback_info info) { return wbp_get_prop(env, info, "_windowNumber"); }
static napi_value wbp_set_winnum(napi_env env, napi_callback_info info) { return wbp_set_prop(env, info, "_windowNumber"); }
static napi_value wbp_get_width(napi_env env, napi_callback_info info) { return wbp_get_prop(env, info, "_borderWidth"); }
static napi_value wbp_set_width(napi_env env, napi_callback_info info) { return wbp_set_prop(env, info, "_borderWidth"); }
static napi_value wbp_get_color(napi_env env, napi_callback_info info) { return wbp_get_prop(env, info, "_borderColor"); }
static napi_value wbp_set_color(napi_env env, napi_callback_info info) { return wbp_set_prop(env, info, "_borderColor"); }

static void add_sync_unimpl(napi_env env, napi_value obj, const char* const* names) {
  for (size_t i = 0; names[i] != NULL; ++i) {
    set_fn(env, obj, names[i], cb_method_not_implemented);
  }
}

static void add_async_unimpl(napi_env env, napi_value obj, const char* const* names) {
  for (size_t i = 0; names[i] != NULL; ++i) {
    set_fn(env, obj, names[i], cb_async_method_not_implemented);
  }
}

static napi_value init_module(napi_env env, napi_value exports) {
  napi_value ns = NULL;

  /* accelerator */
  napi_create_object(env, &ns);
  set_fn(env, ns, "registerDoublePressShortcut", cb_register_double_press);
  set_fn(env, ns, "unregisterDoublePressShortcut", cb_return_false);
  set_fn(env, ns, "unregisterAllDoublePressShortcuts", cb_noop_undef);
  set_fn(env, ns, "checkAccessibilityPermissions", cb_check_accessibility);
  set_fn(env, ns, "registerCombo", cb_register_combo);
  set_fn(env, ns, "unregisterCombo", cb_return_false);
  set_fn(env, ns, "unregisterAllCombos", cb_noop_undef);
  set_fn(env, ns, "getComboTapStats", cb_get_combo_tap_stats);
  set_fn(env, ns, "resetComboTapStats", cb_noop_undef);
  napi_set_named_property(env, exports, "accelerator", ns);

  /* app */
  napi_create_object(env, &ns);
  static const char* const app_sync[] = {
    "getActivationType", "getPackageInfo", "registerRestart",
    "unregisterRestart", "checkValidity", NULL
  };
  static const char* const app_async[] = { "registerPackage", "updateMsix", NULL };
  add_sync_unimpl(env, ns, app_sync);
  add_async_unimpl(env, ns, app_async);
  napi_set_named_property(env, exports, "app", ns);

  /* audio */
  napi_create_object(env, &ns);
  static const char* const audio_sync[] = { "startVoiceIsolatedCapture", NULL };
  static const char* const audio_async[] = {
    "getAudioDeviceDetails", "getMicrophoneMode", "enumerateAudioDevices", NULL
  };
  add_sync_unimpl(env, ns, audio_sync);
  add_async_unimpl(env, ns, audio_async);
  napi_set_named_property(env, exports, "audio", ns);

  /* clipboard */
  napi_create_object(env, &ns);
  static const char* const clip_async[] = { "readText", "clear", "_setAndPaste", NULL };
  add_async_unimpl(env, ns, clip_async);
  napi_set_named_property(env, exports, "clipboard", ns);

  /* fs */
  napi_create_object(env, &ns);
  static const char* const fs_sync[] = { "isMountPoint", NULL };
  add_sync_unimpl(env, ns, fs_sync);
  napi_set_named_property(env, exports, "fs", ns);

  /* huddles (WindowBorderPanelMock) */
  napi_create_object(env, &ns);
  napi_property_descriptor wbp_props[] = {
    { "timerIntervalMs", NULL, NULL, wbp_get_timer, wbp_set_timer, NULL, napi_default_jsproperty, NULL },
    { "windowNumber", NULL, NULL, wbp_get_winnum, wbp_set_winnum, NULL, napi_default_jsproperty, NULL },
    { "borderWidth", NULL, NULL, wbp_get_width, wbp_set_width, NULL, napi_default_jsproperty, NULL },
    { "borderColor", NULL, NULL, wbp_get_color, wbp_set_color, NULL, napi_default_jsproperty, NULL },
    { "showBorderPanel", NULL, cb_noop_undef, NULL, NULL, NULL, napi_default_method, NULL },
    { "hideBorderPanel", NULL, cb_noop_undef, NULL, NULL, NULL, napi_default_method, NULL },
    { "getWindowXPosition", NULL, cb_return_zero, NULL, NULL, NULL, napi_default_method, NULL },
    { "getWindowYPosition", NULL, cb_return_zero, NULL, NULL, NULL, napi_default_method, NULL },
    { "getWindowWidth", NULL, cb_return_zero, NULL, NULL, NULL, napi_default_method, NULL },
    { "getWindowHeight", NULL, cb_return_zero, NULL, NULL, NULL, napi_default_method, NULL }
  };
  napi_value wbp_cls = NULL;
  napi_define_class(env, "WindowBorderPanel", NAPI_AUTO_LENGTH, wbp_ctor, NULL,
                    sizeof(wbp_props) / sizeof(wbp_props[0]), wbp_props, &wbp_cls);
  napi_set_named_property(env, ns, "WindowBorderPanel", wbp_cls);
  napi_set_named_property(env, exports, "huddles", ns);

  /* input */
  napi_create_object(env, &ns);
  static const char* const input_sync[] = { "activateTouchpadHaptics", NULL };
  add_sync_unimpl(env, ns, input_sync);
  napi_set_named_property(env, exports, "input", ns);

  /* power */
  napi_create_object(env, &ns);
  static const char* const power_sync[] = { "isSystemAutomaticallyResumed", NULL };
  add_sync_unimpl(env, ns, power_sync);
  napi_set_named_property(env, exports, "power", ns);

  /* search */
  napi_create_object(env, &ns);
  static const char* const search_sync[] = { "isIndexingAvailable", NULL };
  static const char* const search_async[] = { "addToIndex", "removeFromIndex", "removeAllFromIndex", NULL };
  add_sync_unimpl(env, ns, search_sync);
  add_async_unimpl(env, ns, search_async);
  napi_set_named_property(env, exports, "search", ns);

  /* systemPreferences */
  napi_create_object(env, &ns);
  static const char* const sp_sync[] = { "getModelName", "getNotifierState", NULL };
  static const char* const sp_async[] = {
    "getNotificationPermissionState", "requestNotificationAuthorization",
    "canInitAudioDeviceWin", "getStartupTasks", "getStartupTaskState",
    "enableStartupTask", "disableStartupTask", NULL
  };
  add_sync_unimpl(env, ns, sp_sync);
  add_async_unimpl(env, ns, sp_async);
  napi_set_named_property(env, exports, "systemPreferences", ns);

  /* window */
  napi_create_object(env, &ns);
  static const char* const win_sync[] = {
    "forceAllowFocus", "isVisible", "captureRestorableState",
    "restoreState", "orderWindowBack", NULL
  };
  add_sync_unimpl(env, ns, win_sync);
  napi_set_named_property(env, exports, "window", ns);

  return exports;
}

#define STUB_MODNAME "slackdesktoputils"

/* ============================================================================
 * Target 2: file-handler-info (file_handler_info.node)
 * ============================================================================ */
#elif STUB_TARGET == 2

static napi_value cb_get_handler_info(napi_env env, napi_callback_info info) {
  size_t argc = 1;
  napi_value argv[1] = { NULL };
  napi_get_cb_info(env, info, &argc, argv, NULL, NULL);
  if (argc < 1) {
    napi_throw_type_error(env, NULL, "Expected 1 argument");
    return NULL;
  }
  napi_valuetype t = napi_undefined;
  napi_typeof(env, argv[0], &t);
  if (t != napi_string) {
    napi_throw_type_error(env, NULL, "Expected 1st argument to be string");
    return NULL;
  }
  napi_value res = NULL;
  napi_create_object(env, &res);
  napi_set_named_property(env, res, "handlerPath", get_null_val(env));
  napi_set_named_property(env, res, "friendlyName", get_null_val(env));
  return res;
}

static napi_value init_module(napi_env env, napi_value exports) {
  set_fn(env, exports, "getHandlerInfo", cb_get_handler_info);
  return exports;
}

#define STUB_MODNAME "file_handler_info"

/* ============================================================================
 * Target 3: electron-native-auth (electron_native_auth.node)
 * ============================================================================ */
#elif STUB_TARGET == 3

static napi_value auth_ctor(napi_env env, napi_callback_info info) {
  (void)info;
  napi_throw_error(env, NULL, "this function is not implemented for this platform");
  return NULL;
}

static napi_value init_module(napi_env env, napi_value exports) {
  napi_property_descriptor props[] = {
    { "isAvailable", NULL, cb_return_false, NULL, NULL, NULL, (napi_property_attributes)(napi_static | napi_default_method), NULL }
  };
  napi_value cls = NULL;
  napi_define_class(env, "AuthRequest", NAPI_AUTO_LENGTH, auth_ctor, NULL,
                    sizeof(props) / sizeof(props[0]), props, &cls);
  napi_set_named_property(env, exports, "AuthRequest", cls);
  return exports;
}

#define STUB_MODNAME "electron_native_auth"

/* ============================================================================
 * Target 4: @tinyspeck/native-keymap (keymapping.node)
 * ============================================================================ */
#elif STUB_TARGET == 4

static napi_value cb_get_key_map(napi_env env, napi_callback_info info) {
  (void)info;
  napi_value obj = NULL;
  napi_create_object(env, &obj);
  return obj;
}

static napi_value cb_get_layout(napi_env env, napi_callback_info info) {
  (void)info;
  return get_null_val(env);
}

static napi_value init_module(napi_env env, napi_value exports) {
  set_fn(env, exports, "getKeyMap", cb_get_key_map);
  set_fn(env, exports, "getCurrentKeyboardLayout", cb_get_layout);
  set_fn(env, exports, "onDidChangeKeyboardLayout", cb_noop_undef);
  set_fn(env, exports, "isISOKeyboard", cb_return_false);
  set_fn(env, exports, "ignoreAllEvents", cb_noop_undef);
  return exports;
}

#define STUB_MODNAME "keymapping"

/* ============================================================================
 * Target 5: empty macOS/Windows Linux stubs (cf-prefs, registry, focusassist,
 * notificationstate)
 * ============================================================================ */
#else

static napi_value init_module(napi_env env, napi_value exports) {
  (void)env;
  return exports;
}

#define STUB_MODNAME "slack_empty_stub"

#endif

static napi_module stub_module = {
  1,
  0,
  __FILE__,
  init_module,
  STUB_MODNAME,
  NULL,
  { NULL, NULL, NULL, NULL }
};

__attribute__((constructor))
static void register_stub_module(void) {
  napi_module_register(&stub_module);
}
