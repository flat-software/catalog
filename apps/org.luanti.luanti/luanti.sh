#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"
export SDL_VIDEODRIVER="${SDL_VIDEODRIVER:-wayland,x11}"
export LUANTI_USER_PATH="${LUANTI_USER_PATH:-${XDG_DATA_HOME:-$HOME/.var/app/$FLATPAK_ID/data}/luanti}"
mkdir -p "$LUANTI_USER_PATH"

if [ -x /app/bin/flatport-wayland-scale ] && [ -n "${WAYLAND_DISPLAY:-}" ]; then
  CFG_FILE="$LUANTI_USER_PATH/minetest.conf"
  if [ ! -f "$CFG_FILE" ] || ! grep -qE '^[[:space:]]*(display_density_factor|gui_scaling)[[:space:]]*=' "$CFG_FILE"; then
    SCALE="$(/app/bin/flatport-wayland-scale 2>/dev/null || echo 1.00)"
    if [ "$SCALE" != "1.00" ] && [ "$SCALE" != "1" ]; then
      printf 'display_density_factor = %s\n' "$SCALE" >> "$CFG_FILE"
    fi
  fi
fi

exec /app/bin/luanti.bin "$@"
