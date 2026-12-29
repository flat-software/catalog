#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

export VELOREN_ASSETS="/app/share/veloren/assets"
export VELOREN_USERDATA="${XDG_DATA_HOME:-$HOME/.local/share}/veloren/userdata"
mkdir -p "$VELOREN_USERDATA"

exec /app/bin/veloren-voxygen "$@"
