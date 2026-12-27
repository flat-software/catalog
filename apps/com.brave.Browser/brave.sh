#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

export CHROME_WRAPPER="/app/bin/brave"
export CHROME_DESKTOP="com.brave.Browser.desktop"
export ZYPAK_LD_PRELOAD="${ZYPAK_LD_PRELOAD:-}"

exec zypak-wrapper /app/brave/brave \
  --ozone-platform-hint=auto \
  --enable-features=DbusSecretPortal,SecretPortalKeyProviderUseForEncryption \
  --no-default-browser-check \
  "$@"
