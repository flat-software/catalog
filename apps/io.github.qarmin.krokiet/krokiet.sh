#!/bin/sh
set -eu

export TMPDIR="${TMPDIR:-${XDG_RUNTIME_DIR:-/tmp}/app/${FLATPAK_ID:-io.github.qarmin.krokiet}}"
mkdir -p "$TMPDIR"

exec /app/libexec/krokiet "$@"
