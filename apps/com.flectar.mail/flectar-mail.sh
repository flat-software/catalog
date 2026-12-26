#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"
export LD_LIBRARY_PATH="/app/lib/flectar-mail:/app/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"

exec /app/libexec/flectar-mail "$@"
