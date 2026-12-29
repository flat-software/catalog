#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

if [ -x /app/electron/electron ]; then
  exec zypak-wrapper /app/electron/electron /app/extra/front/resources/app.asar \
    --enable-features=DbusSecretPortal,SecretPortalKeyProviderUseForEncryption \
    "$@"
fi

exec zypak-wrapper /app/extra/front/front \
  --enable-features=DbusSecretPortal,SecretPortalKeyProviderUseForEncryption \
  "$@"
