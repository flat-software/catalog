#!/bin/bash
set -euo pipefail

export GDK_BACKEND=wayland
export TMPDIR="${TMPDIR:-${XDG_RUNTIME_DIR:-/tmp}/app/${FLATPAK_ID:-org.darktable.Darktable}}"
mkdir -p "$TMPDIR"

exec /app/bin/secret-portal-bridge-exec /app/libexec/darktable "$@"
