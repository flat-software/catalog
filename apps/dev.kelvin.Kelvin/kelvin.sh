#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

export APPDIR="/app"
export KELVIN_NGSPICE="/app/lib/libngspice.so.0"

case "${1-}" in
  --version | --help | -h)
    exec /app/libexec/kelvin "$@"
    ;;
  '' | -* | */* | *.*)
    exec /app/libexec/kelvin-app "$@"
    ;;
  *)
    exec /app/libexec/kelvin "$@"
    ;;
esac
