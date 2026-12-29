#define _GNU_SOURCE
#include <dlfcn.h>
#include <stddef.h>
#include <stdlib.h>
#include <string.h>

typedef void (*gl_proc_fn)(void);
typedef gl_proc_fn (*egl_get_proc_fn)(const char *);
typedef unsigned int (*glxew_init_fn)(void);
typedef gl_proc_fn (*glx_get_proc_fn)(const unsigned char *);

static int use_wayland_egl(void) {
    const char *driver = getenv("SDL_VIDEODRIVER");
    if (driver && strcmp(driver, "wayland") == 0) {
        return 1;
    }
    const char *wl = getenv("WAYLAND_DISPLAY");
    const char *x11 = getenv("DISPLAY");
    return (wl && wl[0] != '\0' && (!x11 || x11[0] == '\0'));
}

static gl_proc_fn resolve_egl_or_gl(const char *name) {
    static egl_get_proc_fn egl_get_proc = NULL;
    static void *gl_handle = NULL;
    static int initialized = 0;

    if (!initialized) {
        initialized = 1;
        void *egl = dlopen("libEGL.so.1", RTLD_LAZY | RTLD_LOCAL);
        if (egl) {
            egl_get_proc = (egl_get_proc_fn)dlsym(egl, "eglGetProcAddress");
        }
        gl_handle = dlopen("libGL.so.1", RTLD_LAZY | RTLD_LOCAL);
        if (!gl_handle) {
            gl_handle = dlopen("libOpenGL.so.0", RTLD_LAZY | RTLD_LOCAL);
        }
    }

    gl_proc_fn fn = egl_get_proc ? egl_get_proc(name) : NULL;
    if (!fn && gl_handle) {
        fn = (gl_proc_fn)dlsym(gl_handle, name);
    }
    return fn;
}

unsigned int glxewInit(void) {
    if (use_wayland_egl()) {
        return 0; /* GLEW_OK: Arc uses SDL2/EGL on native Wayland, not GLX */
    }
    glxew_init_fn real_fn = (glxew_init_fn)dlsym(RTLD_NEXT, "glxewInit");
    return real_fn ? real_fn() : 0;
}

gl_proc_fn glXGetProcAddressARB(const unsigned char *name) {
    if (use_wayland_egl()) {
        return resolve_egl_or_gl((const char *)name);
    }
    glx_get_proc_fn real_fn = (glx_get_proc_fn)dlsym(RTLD_NEXT, "glXGetProcAddressARB");
    return real_fn ? real_fn(name) : NULL;
}

gl_proc_fn glXGetProcAddress(const unsigned char *name) {
    if (use_wayland_egl()) {
        return resolve_egl_or_gl((const char *)name);
    }
    glx_get_proc_fn real_fn = (glx_get_proc_fn)dlsym(RTLD_NEXT, "glXGetProcAddress");
    return real_fn ? real_fn(name) : NULL;
}
