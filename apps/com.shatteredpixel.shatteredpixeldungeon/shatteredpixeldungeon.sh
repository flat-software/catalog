#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

exec /app/jre/bin/java \
  -Djava.io.tmpdir="$TMPDIR" \
  -jar /app/share/com.shatteredpixel.shatteredpixeldungeon/ShatteredPD.jar \
  "$@"
