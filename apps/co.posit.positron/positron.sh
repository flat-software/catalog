#!/bin/bash
set -euo pipefail

unset ELECTRON_RUN_AS_NODE
export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

# Seed update.mode=none on first launch so updates flow cleanly through Flatpak
SETTINGS_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/Positron/User"
SETTINGS_FILE="$SETTINGS_DIR/settings.json"
if [ ! -f "$SETTINGS_FILE" ]; then
  mkdir -p "$SETTINGS_DIR"
  printf '{\n  "update.mode": "none"\n}\n' > "$SETTINGS_FILE"
fi

exec zypak-wrapper /app/extra/positron/positron \
  --ozone-platform-hint=auto \
  --enable-wayland-ime \
  --enable-features=WaylandWindowDecorations,DbusSecretPortal,SecretPortalKeyProviderUseForEncryption \
  "$@"
