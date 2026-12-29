#!/bin/bash
set -euo pipefail

# Disable core dumps so decrypted database keys are never written to disk on crash.
ulimit -c 0

unset ELECTRON_RUN_AS_NODE
export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

# Default to an encrypted desktop keyring backend instead of plaintext storage.
if [ -z "${SIGNAL_PASSWORD_STORE:-}" ]; then
  case "${XDG_CURRENT_DESKTOP:-}" in
    *KDE*|*kde*)
      SIGNAL_PASSWORD_STORE="kwallet6"
      ;;
    *)
      SIGNAL_PASSWORD_STORE="gnome-libsecret"
      ;;
  esac
fi

EXTRA_ARGS=(
  "--password-store=${SIGNAL_PASSWORD_STORE}"
  "--ozone-platform-hint=auto"
  "--enable-features=WaylandWindowDecorations,WebRTCPipeWireCapturer,WebRtcPipeWireCamera"
)

if [ "${SIGNAL_DISABLE_GPU:-}" = "1" ]; then
  EXTRA_ARGS+=("--disable-gpu")
fi

exec zypak-wrapper /app/Signal/signal-desktop "${EXTRA_ARGS[@]}" "$@"
