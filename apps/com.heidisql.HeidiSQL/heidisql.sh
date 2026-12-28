#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

export LD_LIBRARY_PATH="/app/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
export MARIADB_PLUGIN_DIR="${MARIADB_PLUGIN_DIR:-/app/lib/mariadb/plugin}"

exec /app/heidisql/heidisql "$@"
