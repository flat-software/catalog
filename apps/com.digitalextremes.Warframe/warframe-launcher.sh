#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

export UMU_ID="umu-230410"
export STEAM_COMPAT_APP_ID="230410"
export SteamAppId="230410"
export NOSTEAM="1"
export PROTON_USE_WOW64="1"

WARFRAME_DIR="${XDG_DATA_HOME}/warframe"
PREFIX_C="${XDG_DATA_HOME}/prefix/pfx/drive_c"
LOCAL_APPDATA="${PREFIX_C}/users/steamuser/AppData/Local"

mkdir -p "$WARFRAME_DIR" "$LOCAL_APPDATA"
if [ ! -e "${LOCAL_APPDATA}/Warframe" ] || [ -L "${LOCAL_APPDATA}/Warframe" ]; then
    ln -sfn "$WARFRAME_DIR" "${LOCAL_APPDATA}/Warframe"
fi

find_launcher() {
    for candidate in \
        "${WARFRAME_DIR}/Downloaded/Public/Tools/Launcher.exe" \
        "${LOCAL_APPDATA}/Warframe/Downloaded/Public/Tools/Launcher.exe" \
        "${PREFIX_C}/Program Files/Warframe/Downloaded/Public/Tools/Launcher.exe"; do
        if [ -f "$candidate" ]; then
            printf '%s\n' "$candidate"
            return 0
        fi
    done
    return 1
}

LAUNCHER=""
if ! LAUNCHER="$(find_launcher)"; then
    /app/bin/flatport-proton-run msiexec /i /app/extra/Warframe.msi /qn || true
    if ! LAUNCHER="$(find_launcher)"; then
        exec /app/bin/flatport-proton-run msiexec /i /app/extra/Warframe.msi
    fi
fi

cd "$(dirname "$LAUNCHER")"
exec /app/bin/flatport-proton-run "$LAUNCHER" "$@"
