#!/bin/bash
set -euo pipefail

export GDK_BACKEND=wayland
export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

exec /app/bin/gimp-3.2 "$@"
