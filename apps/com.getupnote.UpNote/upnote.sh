#!/bin/bash
set -euo pipefail

unset ELECTRON_RUN_AS_NODE
export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

if [ -x /app/electron/electron ]; then
  exec zypak-wrapper /app/electron/electron /app/extra/upnote/resources/app.asar --ozone-platform-hint=auto "$@"
fi

exec zypak-wrapper /app/extra/upnote/upnote --ozone-platform-hint=auto "$@"
