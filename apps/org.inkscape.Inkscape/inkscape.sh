#!/bin/bash
set -euo pipefail

export GDK_BACKEND=wayland
if [ -n "${XDG_RUNTIME_DIR:-}" ]; then
  export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
else
  export TMPDIR="${TMPDIR:-/tmp}"
fi
mkdir -p "$TMPDIR"

exec /app/bin/inkscape-bin "$@"
