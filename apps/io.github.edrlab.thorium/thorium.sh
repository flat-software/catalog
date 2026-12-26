#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"
unset ELECTRON_RUN_AS_NODE

exec zypak-wrapper /app/thorium/thorium --ozone-platform-hint=auto "$@"
