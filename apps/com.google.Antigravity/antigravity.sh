#!/bin/bash
set -euo pipefail

unset ELECTRON_RUN_AS_NODE
export ELECTRON_OZONE_PLATFORM_HINT=auto
export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

exec /app/bin/secret-portal-bridge-exec zypak-wrapper /app/extra/antigravity/antigravity-app \
  --ozone-platform-hint=auto \
  --enable-wayland-ime \
  --enable-features=WaylandWindowDecorations,DbusSecretPortal,SecretPortalKeyProviderUseForEncryption,WebRTCPipeWireCapturer,WebRtcPipeWireCamera \
  "$@"
