#!/bin/bash
set -euo pipefail

# Disable core dumps so unlocked secrets are never written to disk on crash.
ulimit -c 0

unset ELECTRON_RUN_AS_NODE
export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

EXTRA_ARGS=(
  --ozone-platform-hint=auto
  --enable-features=WaylandWindowDecorations,DbusSecretPortal,SecretPortalKeyProviderUseForEncryption
)

exec zypak-wrapper "/app/proton-pass/Proton Pass" "${EXTRA_ARGS[@]}" "$@"
