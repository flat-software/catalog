#!/bin/bash
set -euo pipefail

unset ELECTRON_RUN_AS_NODE
export ELECTRON_OZONE_PLATFORM_HINT=auto
export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

cd /app/extra/grok-bot
exec zypak-wrapper /app/extra/grok-bot/grok-bot \
  --ozone-platform-hint=auto \
  --enable-wayland-ime \
  --enable-features=DbusSecretPortal,SecretPortalKeyProviderUseForEncryption \
  "$@"
