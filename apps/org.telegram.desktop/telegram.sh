#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

unset QT_PLUGIN_PATH
export QT_QPA_PLATFORM="${QT_QPA_PLATFORM:-wayland}"

exec /app/bin/Telegram.bin "$@"
