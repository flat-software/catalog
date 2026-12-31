#!/bin/bash
set -euo pipefail

unset ELECTRON_RUN_AS_NODE
export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"
export BEEKEEPER_DISABLE_UPDATES=1

EXTRA_ARGS=(
  --ozone-platform-hint=auto
  --enable-wayland-ime
  --enable-features=WaylandWindowDecorations,DbusSecretPortal,SecretPortalKeyProviderUseForEncryption
)

if [ -c /dev/nvidia0 ]; then
  EXTRA_ARGS+=(--disable-gpu-sandbox)
fi

exec zypak-wrapper /app/beekeeper-studio/beekeeper-studio-bin "${EXTRA_ARGS[@]}" "$@"
