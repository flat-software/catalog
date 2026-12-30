#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

export LD_LIBRARY_PATH="/app/extra/spokenly/lib/Spokenly:/app/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"

if [ -n "${DISPLAY:-}" ]; then
  export GDK_BACKEND=x11
fi

exec /app/extra/spokenly/bin/spokenly "$@"
