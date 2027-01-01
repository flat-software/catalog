#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

export QT_QPA_PLATFORM="${QT_QPA_PLATFORM:-wayland}"
export OPENSHOT_QT_API="${OPENSHOT_QT_API:-pyqt6}"

exec /app/bin/openshot-qt.bin "$@"
