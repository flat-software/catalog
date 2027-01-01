#!/bin/bash
set -euo pipefail

unset ELECTRON_RUN_AS_NODE
FLATPAK_ID="${FLATPAK_ID:-com.slack.Slack}"
export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

EXTRA_ARGS=(
  --ozone-platform-hint=auto
  --enable-features=WaylandWindowDecorations,WebRTCPipeWireCapturer,WebRtcPipeWireCamera,DbusSecretPortal,SecretPortalKeyProviderUseForEncryption
)
if [ "${DISPLAY_MODE:-}" = "X11" ]; then
  EXTRA_ARGS=(--ozone-platform=x11)
fi

USER_FLAGS=()
if [ -f "${XDG_CONFIG_HOME}/slack-flags.conf" ]; then
  while IFS= read -r line; do
    [[ -z "$line" || "$line" =~ ^[[:space:]]*# ]] && continue
    USER_FLAGS+=("$line")
  done < "${XDG_CONFIG_HOME}/slack-flags.conf"
fi

if [ -x /app/electron/electron ]; then
  exec zypak-wrapper /app/electron/electron -s "${EXTRA_ARGS[@]}" "${USER_FLAGS[@]}" "$@"
fi

exec zypak-wrapper /app/extra/slack/slack -s "${EXTRA_ARGS[@]}" "${USER_FLAGS[@]}" "$@"
