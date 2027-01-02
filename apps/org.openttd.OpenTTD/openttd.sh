#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"
export SDL_VIDEODRIVER="${SDL_VIDEODRIVER:-wayland}"

if [ -x /app/bin/flatport-wayland-scale ] && [ -n "${WAYLAND_DISPLAY:-}" ]; then
  CFG_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/openttd"
  CFG_FILE="$CFG_DIR/openttd.cfg"
  if [ ! -f "$CFG_FILE" ] || ! grep -qE '^[[:space:]]*gui_scale[[:space:]]*=' "$CFG_FILE"; then
    PCT="$(/app/bin/flatport-wayland-scale --percent 2>/dev/null || echo 100)"
    if [ "$PCT" -gt 100 ] 2>/dev/null; then
      [ "$PCT" -gt 500 ] && PCT=500
      mkdir -p "$CFG_DIR"
      if [ ! -f "$CFG_FILE" ]; then
        printf '[misc]\ngui_scale = %s\n' "$PCT" > "$CFG_FILE"
      elif ! grep -qE '^[[:space:]]*\[misc\]' "$CFG_FILE"; then
        printf '\n[misc]\ngui_scale = %s\n' "$PCT" >> "$CFG_FILE"
      fi
    fi
  fi
fi

exec /app/bin/openttd.bin "$@"
