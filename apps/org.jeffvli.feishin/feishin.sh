#!/bin/bash
set -euo pipefail

unset ELECTRON_RUN_AS_NODE
export DISABLE_AUTO_UPDATES=1
export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

exec zypak-wrapper /app/feishin/feishin \
  --ozone-platform-hint=auto \
  --enable-features=DbusSecretPortal,SecretPortalKeyProviderUseForEncryption \
  "$@"
