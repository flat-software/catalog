#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

# Keep embedded WebKitGTK views reliable inside sandboxed Wayland sessions
export WEBKIT_DISABLE_DMABUF_RENDERER="${WEBKIT_DISABLE_DMABUF_RENDERER:-1}"
export WEBKIT_DISABLE_COMPOSITING_MODE="${WEBKIT_DISABLE_COMPOSITING_MODE:-1}"
export LC_NUMERIC=C

export APPDIR=/app/meld
exec /app/bin/secret-portal-bridge-exec "$APPDIR/AppRun" "$@"
