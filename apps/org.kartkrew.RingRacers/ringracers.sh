#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"
export SDL_VIDEODRIVER="${SDL_VIDEODRIVER:-wayland,x11}"
export RINGRACERSWADDIR="${RINGRACERSWADDIR:-/app/share/ringracers}"

exec /app/bin/ringracers.bin "$@"
