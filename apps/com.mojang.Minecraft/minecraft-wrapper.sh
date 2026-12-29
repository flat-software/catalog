#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-${XDG_RUNTIME_DIR:-/tmp}/app/${FLATPAK_ID:-com.mojang.Minecraft}}"
mkdir -p "$TMPDIR"

# Keep game data inside the isolated sandbox (.minecraft via --persist=.minecraft).
MC_DIR="${HOME}/.minecraft"
mkdir -p "$MC_DIR"

if [ -n "${XDG_DATA_HOME:-}" ] && [ ! -e "${XDG_DATA_HOME}/minecraft" ]; then
  mkdir -p "$XDG_DATA_HOME"
  ln -s "$MC_DIR" "${XDG_DATA_HOME}/minecraft"
fi

# Clean up stale Chromium singleton locks left after crashes or hard reboots.
if ! pgrep -f '/app/extra/minecraft-launcher/minecraft-launcher' >/dev/null 2>&1; then
  rm -f \
    "${MC_DIR}/webcache2/SingletonLock" \
    "${MC_DIR}/webcache2/SingletonSocket" \
    "${MC_DIR}/webcache2/SingletonCookie"
fi

LAUNCHER_FLAGS=()
if [ "${MINECRAFT_LAUNCHER_GPU:-0}" != "1" ]; then
  # Avoid CEF UI GPU compositing crashes during launcher startup/login while
  # keeping full hardware OpenGL acceleration enabled for Minecraft itself.
  LAUNCHER_FLAGS+=(--disable-gpu)
fi

if [ -r /app/lib/libsecret-portal-shim.so ]; then
  export LD_PRELOAD="/app/lib/libsecret-portal-shim.so${LD_PRELOAD:+:$LD_PRELOAD}"
fi

exec /app/extra/minecraft-launcher/minecraft-launcher \
  "${LAUNCHER_FLAGS[@]}" \
  --workDir "$MC_DIR" \
  "$@"
