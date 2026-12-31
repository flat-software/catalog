#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"
export SDL_VIDEODRIVER="${SDL_VIDEODRIVER:-wayland,x11}"
export ALSOFT_DRIVERS="${ALSOFT_DRIVERS:-pulse}"

exec /app/bin/supertuxkart.bin "$@"
