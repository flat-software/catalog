#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

export CHROME_WRAPPER="/app/bin/chrome"
export CHROME_DESKTOP="com.google.Chrome.desktop"
export ZYPAK_LD_PRELOAD="${ZYPAK_LD_PRELOAD:-}"

# Keep Chrome on the bundled Widevine CDM so component updates cannot break playback under Zypak.
widevine_path="${XDG_CONFIG_HOME}/google-chrome/WidevineCdm"
mkdir -p "${XDG_CONFIG_HOME}/google-chrome"
if [ -d "$widevine_path" ]; then
  rm -rf -- "$widevine_path"
fi
touch "$widevine_path"

exec zypak-wrapper /app/extra/chrome \
  --ozone-platform-hint=auto \
  --enable-features=WaylandWindowDecorations,WebRTCPipeWireCapturer,WebRtcPipeWireCamera,DbusSecretPortal,SecretPortalKeyProviderUseForEncryption \
  --no-default-browser-check \
  "$@"
