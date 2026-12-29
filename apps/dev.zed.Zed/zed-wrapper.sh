#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

export ZED_UPDATE_EXPLANATION="${ZED_UPDATE_EXPLANATION:-Please use Flatport or flatpak update to update Zed}"

exec /app/libexec/zed-editor "$@"
