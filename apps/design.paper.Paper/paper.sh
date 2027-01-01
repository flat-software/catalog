#!/bin/bash
set -euo pipefail

unset ELECTRON_RUN_AS_NODE
export ELECTRON_OZONE_PLATFORM_HINT=auto
export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

cd /app/extra/paper
exec zypak-wrapper /app/extra/paper/paper-desktop \
  --ozone-platform-hint=auto \
  --enable-wayland-ime \
  --enable-features=WaylandWindowDecorations,DbusSecretPortal,SecretPortalKeyProviderUseForEncryption \
  "$@"
