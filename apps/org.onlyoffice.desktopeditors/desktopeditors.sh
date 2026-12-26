#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"
export LD_LIBRARY_PATH="/app/bin/opt/onlyoffice/desktopeditors${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
export CUSTOM_FONTS_PATH="/run/host/usr/local/share/fonts"

cd /app/bin/opt/onlyoffice/desktopeditors
exec ./DesktopEditors "$@"
