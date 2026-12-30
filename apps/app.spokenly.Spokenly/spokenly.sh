#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

export LD_LIBRARY_PATH="/app/extra/spokenly/lib/Spokenly:/app/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"

# Prefer native Wayland whenever the compositor exposes wlr-layer-shell
# (Plasma, COSMIC, wlroots); fall back to XWayland on compositors without it (e.g. GNOME).
if [ -n "${WAYLAND_DISPLAY:-}" ] && /app/libexec/check-layer-shell; then
  export GDK_BACKEND=wayland
elif [ -n "${DISPLAY:-}" ]; then
  export GDK_BACKEND=x11
  export WEBKIT_DISABLE_DMABUF_RENDERER="${WEBKIT_DISABLE_DMABUF_RENDERER:-1}"
  unset WAYLAND_DISPLAY
fi

exec /app/extra/spokenly/bin/spokenly "$@"
