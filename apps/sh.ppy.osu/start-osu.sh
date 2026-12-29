#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

export OSU_EXTERNAL_UPDATE_PROVIDER=1

exec '/app/bin/osu!' "$@"
