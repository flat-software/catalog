#!/bin/bash
set -euo pipefail

unset ELECTRON_RUN_AS_NODE
export ELECTRON_OZONE_PLATFORM_HINT=auto
export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

exec zypak-wrapper /app/notesnook/notesnook \
  --ozone-platform-hint=wayland \
  --enable-wayland-ime \
  --enable-features=UseOzonePlatform,WaylandWindowDecorations,DbusSecretPortal,SecretPortalKeyProviderUseForEncryption \
  "$@"
