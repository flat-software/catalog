#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

export UMU_ID="umu-zzz"
export UMU_USE_STEAM="1"
export STEAM_COMPAT_APP_ID="4162040"
export SteamAppId="4162040"
export WINE_DISABLE_VULKAN_OPWR="1"
export PROTON_USE_WOW64="1"

PREFIX_C="${XDG_DATA_HOME}/prefix/pfx/drive_c"
LAUNCHER=""
for candidate in \
    "${PREFIX_C}/Program Files/HoYoPlay/launcher.exe" \
    "${PREFIX_C}/Program Files/HoYoPlay/HoYoPlay.exe" \
    "${PREFIX_C}/Program Files (x86)/HoYoPlay/launcher.exe"; do
    if [ -f "$candidate" ]; then
        LAUNCHER="$candidate"
        break
    fi
done

if [ -n "$LAUNCHER" ]; then
    cd "$(dirname "$LAUNCHER")"
    exec /app/bin/flatport-proton-run "$LAUNCHER" "$@"
fi

exec /app/bin/flatport-proton-run /app/extra/ZenlessZoneZeroSetup.exe "$@"
