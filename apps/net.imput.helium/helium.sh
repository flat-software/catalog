#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

export CHROME_WRAPPER="/app/bin/helium"
export CHROME_DESKTOP="net.imput.helium.desktop"
export ZYPAK_LD_PRELOAD="${ZYPAK_LD_PRELOAD:-}"

exec zypak-wrapper /app/helium/helium \
  --ozone-platform-hint=auto \
  --enable-features=DbusSecretPortal,SecretPortalKeyProviderUseForEncryption \
  "$@"
