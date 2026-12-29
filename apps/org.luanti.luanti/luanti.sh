#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"
export SDL_VIDEODRIVER="${SDL_VIDEODRIVER:-wayland,x11}"
export LUANTI_USER_PATH="${LUANTI_USER_PATH:-${XDG_DATA_HOME:-$HOME/.var/app/$FLATPAK_ID/data}/luanti}"
mkdir -p "$LUANTI_USER_PATH"

exec /app/bin/luanti.bin "$@"
