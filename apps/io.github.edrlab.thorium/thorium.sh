#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

# Thorium 3.5+'s anti-tamper check exits(0) if any ELECTRON_* env var is present.
for var in $(env | awk -F= '/^ELECTRON_/ {print $1}'); do
  unset "$var"
done
unset NODE_OPTIONS NODE_EXTRA_CA_CERTS

exec zypak-wrapper /app/thorium/thorium --ozone-platform-hint=auto "$@"
