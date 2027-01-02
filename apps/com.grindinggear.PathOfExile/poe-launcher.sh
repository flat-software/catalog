#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

GAME_DIR="${XDG_DATA_HOME}/poe"
USER_DIR="${XDG_DATA_HOME}/poe-user"
POE_EXE="${GAME_DIR}/PathOfExile.exe"
mkdir -p "$GAME_DIR" "$USER_DIR/documents" "$USER_DIR/roaming"

if [ ! -f "$POE_EXE" ]; then
    cp /app/extra/PathOfExile.exe "$POE_EXE"
fi
if [ ! -f "${GAME_DIR}/Content.ggpk" ]; then
    : > "${GAME_DIR}/Content.ggpk"
fi

# Path of Exile is self-contained in $GAME_DIR plus its Documents and Roaming
# folders; rebuild the Wine/Proton prefix freshly from immutable /app/proton on every launch.
export FLATPORT_PROTON_EPHEMERAL_PREFIX="1"
export FLATPORT_PROTON_PERSIST_LINKS="users/steamuser/Documents/My Games/Path of Exile=${USER_DIR}/documents;users/steamuser/AppData/Roaming/Path of Exile=${USER_DIR}/roaming"

export UMU_ID="umu-238960"
export STEAM_COMPAT_APP_ID="238960"
export SteamAppId="238960"
export NOSTEAM="1"
export PROTON_USE_WOW64="1"

cd "$GAME_DIR"
exec /app/bin/flatport-proton-run "$POE_EXE" "$@"
