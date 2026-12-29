#!/bin/bash
set -euo pipefail

unset ELECTRON_RUN_AS_NODE
export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"
export LD_LIBRARY_PATH="/app/extra/beeper/usr/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"

LAUNCHER="$(cat /app/extra/launcher 2>/dev/null || echo beepertexts)"
exec zypak-wrapper "/app/extra/beeper/$LAUNCHER" \
  --ozone-platform-hint=auto \
  --enable-features=DbusSecretPortal,SecretPortalKeyProviderUseForEncryption \
  "$@"
