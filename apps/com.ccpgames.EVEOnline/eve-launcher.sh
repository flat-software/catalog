#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

export UMU_ID="umu-8500"
export STEAM_COMPAT_APP_ID="8500"
export SteamAppId="8500"
export NOSTEAM="1"
export PROTON_USE_WOW64="1"

PREFIX_C="${XDG_DATA_HOME}/prefix/pfx/drive_c"
LAUNCHER=""
for candidate in \
    "${PREFIX_C}/users/steamuser/AppData/Local/eve-online/eve-online.exe" \
    "${PREFIX_C}/users/steamuser/AppData/Local/eve-online/current/eve-online.exe" \
    "${PREFIX_C}/Program Files/EVE Online/eve-online.exe"; do
    if [ -f "$candidate" ]; then
        LAUNCHER="$candidate"
        break
    fi
done

if [ -z "$LAUNCHER" ] && [ -d "${PREFIX_C}/users/steamuser/AppData/Local/eve-online" ]; then
    LAUNCHER="$(find "${PREFIX_C}/users/steamuser/AppData/Local/eve-online" -maxdepth 2 -name 'eve-online.exe' -type f | sort -V | tail -n 1 || true)"
fi

if [ -n "$LAUNCHER" ]; then
    cd "$(dirname "$LAUNCHER")"
    exec /app/bin/flatport-proton-run "$LAUNCHER" "$@"
fi

exec /app/bin/flatport-proton-run /app/extra/eve-online-Setup.exe "$@"
