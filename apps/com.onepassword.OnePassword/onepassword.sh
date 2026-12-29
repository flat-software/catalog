#!/bin/bash
set -euo pipefail

# Disable core dumps so unlocked secrets are never written to disk on crash.
ulimit -c 0

unset ELECTRON_RUN_AS_NODE
export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

EXTRA_ARGS=(
  --ozone-platform-hint=auto
  --enable-features=WaylandWindowDecorations,UseOzonePlatform,WebRTCPipeWireCapturer,DbusSecretPortal,SecretPortalKeyProviderUseForEncryption
)
if [ "${DISPLAY_MODE:-}" = "X11" ]; then
  EXTRA_ARGS=(
    --enable-features=UseOzonePlatform,DbusSecretPortal,SecretPortalKeyProviderUseForEncryption
    --ozone-platform=x11
  )
fi

exec zypak-wrapper /app/extra/1password/1password "${EXTRA_ARGS[@]}" "$@"
