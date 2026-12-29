#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

GAME_DIR="${XDG_DATA_HOME}/gw2"
USER_DIR="${XDG_DATA_HOME}/gw2-user"
GW2_EXE="${GAME_DIR}/Gw2-64.exe"
mkdir -p "$GAME_DIR" "$USER_DIR/roaming" "$USER_DIR/documents"

if [ ! -f "$GW2_EXE" ]; then
    cp /app/extra/Gw2Setup-64.exe "$GW2_EXE"
fi

# Guild Wars 2 is self-contained in $GAME_DIR + two user folders; rebuild the
# Wine/Proton prefix freshly from immutable /app/proton on every launch.
export FLATPORT_PROTON_EPHEMERAL_PREFIX="1"
export FLATPORT_PROTON_PERSIST_LINKS="users/steamuser/AppData/Roaming/Guild Wars 2=${USER_DIR}/roaming;users/steamuser/Documents/Guild Wars 2=${USER_DIR}/documents"

export UMU_ID="umu-1284210"
export STEAM_COMPAT_APP_ID="1284210"
export SteamAppId="1284210"
export NOSTEAM="1"
export PROTON_USE_WOW64="1"

cd "$GAME_DIR"
exec /app/bin/flatport-proton-run "$GW2_EXE" "$@"
