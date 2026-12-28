#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

export CHROME_WRAPPER="/app/bin/brave-origin"
export CHROME_DESKTOP="com.brave.Origin.desktop"
export ZYPAK_LD_PRELOAD="${ZYPAK_LD_PRELOAD:-}"
export ZYPAK_EXPOSE_WIDEVINE_PATH="${XDG_CONFIG_HOME:-$HOME/.config}/BraveSoftware/Brave-Origin/WidevineCdm"

exec zypak-wrapper /app/brave-origin/brave \
  --ozone-platform-hint=auto \
  --enable-features=DbusSecretPortal,SecretPortalKeyProviderUseForEncryption \
  --no-default-browser-check \
  "$@"
