#!/bin/bash
set -euo pipefail

# Standard Electron Wayland + TMPDIR launcher for flat-software packages.
# Usage: source or exec via app wrapper passing the Electron binary path.
export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

exec zypak-wrapper "$@"
