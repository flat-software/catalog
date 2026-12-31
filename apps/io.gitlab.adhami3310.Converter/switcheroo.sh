#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR" "${XDG_CACHE_HOME:-$HOME/.cache}/tmp"

exec /app/libexec/switcheroo "$@"
