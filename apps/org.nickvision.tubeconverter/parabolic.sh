#!/usr/bin/env bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

exec /app/lib/org.nickvision.tubeconverter/Nickvision.Parabolic.GNOME "$@"
