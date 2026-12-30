#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

export QT_QPA_PLATFORM="${QT_QPA_PLATFORM:-wayland}"

readonly arg1='chrome-extension://oboonakemofpalcgghocfoadofidjkkk'
readonly arg2='keepassxc-browser@keepassxc.org'

if [[ "${1:-}" =~ "$arg1" || "${2:-}" == "$arg2" ]]; then
    exec /app/bin/keepassxc-proxy "$@"
elif [[ "${1:-}" == "cli" ]]; then
    exec /app/bin/keepassxc-cli "${@:2}"
else
    exec /app/bin/keepassxc.bin "$@"
fi
