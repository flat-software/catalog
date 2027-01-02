#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

export SDL_VIDEODRIVER="${SDL_VIDEODRIVER:-wayland}"
export ALSOFT_DRIVERS="${ALSOFT_DRIVERS:-pulse}"

PROG="$(basename "$0")"
IS_SERVER=0
case "$PROG" in
  openra-ra-server)  MOD_ID="ra";  IS_SERVER=1; APP_ID="net.openra.OpenRA" ;;
  openra-cnc-server) MOD_ID="cnc"; IS_SERVER=1; APP_ID="net.openra.OpenRA.cnc" ;;
  openra-d2k-server) MOD_ID="d2k"; IS_SERVER=1; APP_ID="net.openra.OpenRA.d2k" ;;
  openra-cnc)        MOD_ID="cnc"; APP_ID="net.openra.OpenRA.cnc" ;;
  openra-d2k)        MOD_ID="d2k"; APP_ID="net.openra.OpenRA.d2k" ;;
  *)                 MOD_ID="ra";  APP_ID="net.openra.OpenRA" ;;
esac

export SDL_VIDEO_WAYLAND_WMCLASS="$APP_ID"
export SDL_APP_ID="$APP_ID"

cd /app/lib/openra

if [ "$IS_SERVER" = "1" ]; then
  exec ./OpenRA.Server "Game.Mod=${MOD_ID}" "$@"
fi

VERSION="$(head -n1 /app/lib/openra/VERSION)"
PROTOCOL_PREFIX="openra-${MOD_ID}-${VERSION}://"
JOIN_ARGS=()
if [ $# -ge 1 ] && [ "${1#"$PROTOCOL_PREFIX"}" != "$1" ]; then
  JOIN_ARGS=("Launch.Connect=${1#"$PROTOCOL_PREFIX"}")
  shift
fi

exec ./OpenRA \
  "Game.Mod=${MOD_ID}" \
  "Engine.LaunchPath=/app/bin/openra-${MOD_ID}" \
  "${JOIN_ARGS[@]}" \
  "$@"
