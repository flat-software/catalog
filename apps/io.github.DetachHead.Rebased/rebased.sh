#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

export IDEA_RESTART_VIA_EXIT_CODE=88

exec /app/bin/secret-portal-bridge-exec /app/libexec/rebased-run "$@"
