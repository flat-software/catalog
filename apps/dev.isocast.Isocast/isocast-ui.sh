#!/bin/sh
set -eu
export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"
exec /app/bin/secret-portal-bridge-exec /app/lib/isocast/isocast-ui "$@"
