#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

# Keep Quiet's default "Quiet Notes" library inside persistent app data when no
# host Documents folder is exposed to the sandbox. Users can add any host folder
# in place through the system folder picker portal.
XDG_CFG="${XDG_CONFIG_HOME:-$HOME/.config}"
XDG_DATA="${XDG_DATA_HOME:-$HOME/.local/share}"
mkdir -p "$XDG_CFG" "$XDG_DATA/Documents"
if [ ! -f "$XDG_CFG/user-dirs.dirs" ]; then
  printf 'XDG_DOCUMENTS_DIR="%s"\n' "$XDG_DATA/Documents" > "$XDG_CFG/user-dirs.dirs"
fi

exec /app/bin/secret-portal-bridge-exec /app/libexec/quiet_md "$@"
