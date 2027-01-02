#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

export APPDIR="/app"
export KELVIN_NGSPICE="/app/lib/libngspice.so.0"

exec /app/libexec/kelvin "$@"
