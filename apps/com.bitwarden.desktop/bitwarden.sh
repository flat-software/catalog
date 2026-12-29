#!/bin/bash
set -euo pipefail

# Disable core dumps so secrets are never written to disk on crash.
ulimit -c 0

unset ELECTRON_RUN_AS_NODE
export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

if [ -f /app/Bitwarden/libprocess_isolation.so ]; then
  export ZYPAK_LD_PRELOAD="/app/Bitwarden/libprocess_isolation.so${ZYPAK_LD_PRELOAD:+:$ZYPAK_LD_PRELOAD}"
  export PROCESS_ISOLATION_LD_PRELOAD="/app/Bitwarden/libprocess_isolation.so"
fi

EXTRA_ARGS=(
  --ozone-platform-hint=auto
  --enable-features=DbusSecretPortal,SecretPortalKeyProviderUseForEncryption
)
if [ "${DISPLAY_MODE:-}" = "X11" ]; then
  EXTRA_ARGS=(
    --enable-features=UseOzonePlatform,DbusSecretPortal,SecretPortalKeyProviderUseForEncryption
    --ozone-platform=x11
  )
fi

exec zypak-wrapper /app/Bitwarden/bitwarden-app "${EXTRA_ARGS[@]}" "$@"
