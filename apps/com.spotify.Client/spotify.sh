#!/bin/bash
set -euo pipefail

FLATPAK_ID="${FLATPAK_ID:-com.spotify.Client}"
export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR" "${XDG_CONFIG_HOME}/spotify"

openuri() {
  local arg
  for arg in "$@"; do
    if [[ "$arg" == spotify:* ]]; then
      if gdbus call -e -d org.mpris.MediaPlayer2.spotify \
        -o /org/mpris/MediaPlayer2 \
        -m org.mpris.MediaPlayer2.Player.OpenUri "$arg" >/dev/null 2>&1; then
        return 0
      else
        return 1
      fi
    fi
  done
  return 2
}

waitandopenuri() {
  if gdbus wait -e -t 5 org.mpris.MediaPlayer2.spotify >/dev/null 2>&1; then
    openuri "$@" || true
  fi
}

URI_HANDLED=2
if openuri "$@"; then
  URI_HANDLED=0
else
  URI_HANDLED=$?
fi

if [ "$URI_HANDLED" -eq 0 ]; then
  exit 0
fi

EXTRA_FLAGS=()
if [ -n "${WAYLAND_DISPLAY:-}" ] && [ "${DISPLAY_MODE:-}" != "X11" ]; then
  EXTRA_FLAGS+=(
    --enable-features=UseOzonePlatform
    --ozone-platform=wayland
  )
fi

if [ -f "${XDG_CONFIG_HOME}/spotify-flags.conf" ]; then
  while IFS= read -r line; do
    [[ -z "$line" || "$line" =~ ^[[:space:]]*# ]] && continue
    EXTRA_FLAGS+=("$line")
  done < "${XDG_CONFIG_HOME}/spotify-flags.conf"
fi

if [ "$URI_HANDLED" -eq 1 ]; then
  PULSE_PROP_application.icon_name="com.spotify.Client" \
    LD_PRELOAD="/app/lib/spotify-preload.so${LD_PRELOAD:+:$LD_PRELOAD}" \
    /app/extra/spotify/spotify "${EXTRA_FLAGS[@]}" "$@" &
  SPOTIFY_PID=$!
  waitandopenuri "$@"
  wait "$SPOTIFY_PID"
else
  exec env \
    PULSE_PROP_application.icon_name="com.spotify.Client" \
    LD_PRELOAD="/app/lib/spotify-preload.so${LD_PRELOAD:+:$LD_PRELOAD}" \
    /app/extra/spotify/spotify "${EXTRA_FLAGS[@]}" "$@"
fi
