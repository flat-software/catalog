#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

VOTV_EXE="$(find /app/extra/game -maxdepth 4 -iname 'VotV.exe' -type f | head -n 1 || true)"
if [ -z "$VOTV_EXE" ]; then
    VOTV_EXE="$(find /app/extra/game -maxdepth 6 -iname 'VotV-Win64-Shipping.exe' -type f | head -n 1 || true)"
fi

if [ -z "$VOTV_EXE" ]; then
    echo "Voices of the Void executable not found in /app/extra/game" >&2
    exit 1
fi

export NOSTEAM="1"
export PROTON_USE_WOW64="1"
export WINE_DO_NOT_CREATE_DXGI_DEVICE_MANAGER="1"

cd "$(dirname "$VOTV_EXE")"
exec /app/bin/flatport-proton-run "$VOTV_EXE" -dx11 "$@"
