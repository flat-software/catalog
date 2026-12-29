#!/bin/bash
set -euo pipefail

unset ELECTRON_RUN_AS_NODE
FLATPAK_ID="${FLATPAK_ID:-com.discordapp.Discord}"
export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

# Bridge Discord Rich Presence IPC socket to the standard per-app runtime path.
OUR_SOCKET="${XDG_RUNTIME_DIR}/app/${FLATPAK_ID}/discord-ipc-0"
DISCORD_SOCKET="${XDG_RUNTIME_DIR}/discord-ipc-0"
socat_pid=""

if [ -S "${OUR_SOCKET}" ]; then
  if ! socat -u OPEN:/dev/null "UNIX-CONNECT:${OUR_SOCKET}" 2>/dev/null; then
    rm -f "${OUR_SOCKET}"
  fi
fi

if [ ! -S "${OUR_SOCKET}" ]; then
  socat "UNIX-LISTEN:${OUR_SOCKET},forever,fork" "UNIX-CONNECT:${DISCORD_SOCKET}" &
  socat_pid=$!
  trap 'if [ -n "${socat_pid:-}" ]; then kill -TERM "${socat_pid}" 2>/dev/null || true; fi' EXIT
fi

# Pre-seed SKIP_HOST_UPDATE and SKIP_MODULE_UPDATE so Discord never blocks on an in-app updater loop.
disable-breaking-updates.py

# Seed writable copies of MediaPipe models for video background segmentation.
mediapipe_store="/app/extra/discord/mediapipe_models"
mediapipe_models="${XDG_DATA_HOME:-/var/data}/mediapipe_models"
mkdir -p "${mediapipe_models}"
for model in "${mediapipe_store}"/*.tflite; do
  [ -f "${model}" ] || continue
  if ! cmp -s "${model}" "${mediapipe_models}/${model##*/}"; then
    cp -f "${model}" "${mediapipe_models}/"
  fi
done

EXTRA_ARGS=(
  --ozone-platform-hint=auto
  --enable-features=WaylandWindowDecorations,WebRTCPipeWireCapturer,WebRtcPipeWireCamera
)
if [ "${DISPLAY_MODE:-}" = "X11" ]; then
  EXTRA_ARGS=(--ozone-platform=x11)
fi

USER_FLAGS=()
if [ -f "${XDG_CONFIG_HOME}/discord-flags.conf" ]; then
  while IFS= read -r line; do
    [[ -z "$line" || "$line" =~ ^[[:space:]]*# ]] && continue
    USER_FLAGS+=("$line")
  done < "${XDG_CONFIG_HOME}/discord-flags.conf"
fi

zypak-wrapper /app/extra/discord/Discord "${EXTRA_ARGS[@]}" "${USER_FLAGS[@]}" "$@"
