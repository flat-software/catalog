#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

UNCIV_DATA="${XDG_DATA_HOME:-$HOME/.local/share}/unciv"
mkdir -p "$UNCIV_DATA"
cd "$UNCIV_DATA"

exec /app/jre/bin/java \
  -Djava.io.tmpdir="$TMPDIR" \
  -Xmx4G \
  -jar /app/share/io.github.yairm210.unciv/Unciv.jar \
  --data-dir="$UNCIV_DATA" \
  "$@"
