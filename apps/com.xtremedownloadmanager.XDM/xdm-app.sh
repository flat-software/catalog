#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

export XDM_WAYLAND="${XDM_WAYLAND:-1}"

exec /app/xdm/bin/xdm-app "$@"
