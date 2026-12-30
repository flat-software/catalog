#!/bin/bash
set -euo pipefail

# Disable core dumps so decrypted mail session data is never written to disk on crash.
ulimit -c 0

unset ELECTRON_RUN_AS_NODE
export ELECTRON_OZONE_PLATFORM_HINT=auto
export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

exec zypak-wrapper "/app/proton-mail/Proton Mail" \
  --ozone-platform-hint=wayland \
  --enable-features=UseOzonePlatform,WaylandWindowDecorations,DbusSecretPortal,SecretPortalKeyProviderUseForEncryption \
  "$@"
