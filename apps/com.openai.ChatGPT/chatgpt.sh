#!/bin/bash
set -euo pipefail

[ -f /app/extra/app.env ] || { echo "chatgpt: /app/extra/app.env missing" >&2; exit 1; }
# shellcheck source=/dev/null
. /app/extra/app.env

unset ELECTRON_RUN_AS_NODE
export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

exec zypak-wrapper "$APP_BIN" \
  --ozone-platform-hint=auto \
  --enable-wayland-ime \
  --enable-features=DbusSecretPortal,SecretPortalKeyProviderUseForEncryption \
  "$@"
