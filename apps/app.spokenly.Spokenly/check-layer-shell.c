#include <string.h>
#include <wayland-client.h>

static int found = 0;

static void on_global(void *data, struct wl_registry *reg, uint32_t name,
                      const char *interface, uint32_t version) {
    (void)data;
    (void)reg;
    (void)name;
    (void)version;
    if (strcmp(interface, "zwlr_layer_shell_v1") == 0) {
        found = 1;
    }
}

static void on_global_remove(void *data, struct wl_registry *reg, uint32_t name) {
    (void)data;
    (void)reg;
    (void)name;
}

int main(void) {
    struct wl_display *display = wl_display_connect(NULL);
    if (!display) {
        return 1;
    }
    struct wl_registry *registry = wl_display_get_registry(display);
    static const struct wl_registry_listener listener = {on_global, on_global_remove};
    wl_registry_add_listener(registry, &listener, NULL);
    wl_display_roundtrip(display);
    wl_registry_destroy(registry);
    wl_display_disconnect(display);
    return found ? 0 : 1;
}
