#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

SRC="/app/extra/wt.tar.gz"
DATA_DIR="${XDG_DATA_HOME}/WarThunder"
FLAT_VERSION="/app/extra/version.txt"
DATA_VERSION="${DATA_DIR}/version.txt"

if [ ! -f "$DATA_VERSION" ] || ! cmp -s "$FLAT_VERSION" "$DATA_VERSION"; then
    mkdir -p "$DATA_DIR"
    tar --no-same-owner -xzf "$SRC" -C "$XDG_DATA_HOME"
    cp -f "$FLAT_VERSION" "$DATA_VERSION"
fi

cd "$DATA_DIR"
exec "${DATA_DIR}/launcher" "$@"
