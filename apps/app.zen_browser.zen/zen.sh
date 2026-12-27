#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"
export MOZ_ENABLE_WAYLAND=1
export MOZ_DBUS_REMOTE=1

exec /app/zen/zen --name app.zen_browser.zen "$@"
