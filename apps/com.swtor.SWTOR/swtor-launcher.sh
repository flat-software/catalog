#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

export UMU_ID="umu-1286830"
export STEAM_COMPAT_APP_ID="1286830"
export SteamAppId="1286830"
export NOSTEAM="1"
export PROTON_USE_WOW64="1"

PREFIX_C="${XDG_DATA_HOME}/prefix/pfx/drive_c"
LAUNCHER=""
for candidate in \
    "${PREFIX_C}/Program Files/Electronic Arts/BioWare/Star Wars - The Old Republic/launcher.exe" \
    "${PREFIX_C}/Program Files (x86)/Electronic Arts/BioWare/Star Wars - The Old Republic/launcher.exe" \
    "${PREFIX_C}/Program Files/Broadsword/Star Wars - The Old Republic/launcher.exe" \
    "${PREFIX_C}/Program Files (x86)/Broadsword/Star Wars - The Old Republic/launcher.exe"; do
    if [ -f "$candidate" ]; then
        LAUNCHER="$candidate"
        break
    fi
done

if [ -n "$LAUNCHER" ]; then
    cd "$(dirname "$LAUNCHER")"
    exec /app/bin/flatport-proton-run "$LAUNCHER" "$@"
fi

exec /app/bin/flatport-proton-run /app/extra/SWTOR_setup.exe "$@"
