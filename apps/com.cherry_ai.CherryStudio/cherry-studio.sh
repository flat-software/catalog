#!/bin/bash
set -euo pipefail

unset ELECTRON_RUN_AS_NODE
export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"
export ELECTRON_OZONE_PLATFORM_HINT=auto

exec zypak-wrapper /app/cherry-studio/CherryStudio \
  --ozone-platform-hint=auto \
  --enable-wayland-ime \
  --enable-features=WaylandWindowDecorations,DbusSecretPortal,SecretPortalKeyProviderUseForEncryption \
  "$@"
