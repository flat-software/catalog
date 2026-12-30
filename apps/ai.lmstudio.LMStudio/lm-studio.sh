#!/bin/bash
set -euo pipefail

unset ELECTRON_RUN_AS_NODE
export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"
export ELECTRON_OZONE_PLATFORM_HINT=auto
export LD_LIBRARY_PATH="/app/extra/lmstudio/usr/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"

exec zypak-wrapper /app/extra/lmstudio/lm-studio \
  --ozone-platform-hint=wayland \
  --enable-wayland-ime \
  --enable-features=WaylandWindowDecorations,DbusSecretPortal,SecretPortalKeyProviderUseForEncryption \
  "$@"
