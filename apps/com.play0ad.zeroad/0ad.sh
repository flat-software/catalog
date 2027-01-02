#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"
export SDL_VIDEODRIVER="${SDL_VIDEODRIVER:-wayland,x11}"

if [ -x /app/bin/flatport-wayland-scale ] && [ -n "${WAYLAND_DISPLAY:-}" ]; then
  CFG_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/0ad/config"
  CFG_FILE="$CFG_DIR/user.cfg"
  if [ ! -f "$CFG_FILE" ] || ! grep -qE '^[[:space:]]*gui\.scale[[:space:]]*=' "$CFG_FILE"; then
    SCALE="$(/app/bin/flatport-wayland-scale 2>/dev/null || echo 1.00)"
    if [ "$SCALE" != "1.00" ] && [ "$SCALE" != "1" ]; then
      mkdir -p "$CFG_DIR"
      printf 'gui.scale = "%s"\n' "$SCALE" >> "$CFG_FILE"
    fi
  fi
fi

exec /app/bin/pyrogenesis "$@"
