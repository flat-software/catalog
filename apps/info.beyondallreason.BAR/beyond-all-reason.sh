#!/bin/bash
set -euo pipefail

unset ELECTRON_RUN_AS_NODE
export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

DATA_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/beyond-all-reason"
mkdir -p "$DATA_DIR"

LAUNCHER="$(cat /app/bar/.launcher-name 2>/dev/null || echo beyond-all-reason)"
exec zypak-wrapper "/app/bar/$LAUNCHER" --ozone-platform-hint=auto --disable-launcher-update -w "$DATA_DIR" "$@"
