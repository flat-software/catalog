#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

DATA_DIR="${HOME}/.albiononline"
EXTRA_LAUNCHER="/app/extra/launcher"
USER_LAUNCHER="${DATA_DIR}/launcher"

mkdir -p "$DATA_DIR"
if [ ! -f "${USER_LAUNCHER}/version.txt" ] || ! cmp -s "${EXTRA_LAUNCHER}/version.txt" "${USER_LAUNCHER}/version.txt"; then
    rm -rf "$USER_LAUNCHER"
    cp -a "$EXTRA_LAUNCHER" "$USER_LAUNCHER"
fi
chmod +x "${USER_LAUNCHER}/Albion-Online" 2>/dev/null || true

cd "$DATA_DIR"
export LD_LIBRARY_PATH="${USER_LAUNCHER}${LD_LIBRARY_PATH:+:${LD_LIBRARY_PATH}}"
exec "${USER_LAUNCHER}/Albion-Online" "$@"
