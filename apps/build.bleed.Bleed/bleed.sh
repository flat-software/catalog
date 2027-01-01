#!/bin/bash
set -euo pipefail

export BLEED_ASSETS_DIR="/app/share/bleed/public"
export BLEED_NO_UPDATE_CHECK=1
export GDK_BACKEND="wayland"
export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

exec /app/libexec/bleed-desktop "$@"
