#!/bin/bash
set -euo pipefail

unset ELECTRON_RUN_AS_NODE
export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

EXTRA_ARGS=(
  --ozone-platform-hint=auto
  --enable-features=WaylandWindowDecorations,UseOzonePlatform
)
if [ "${DISPLAY_MODE:-}" = "X11" ]; then
  EXTRA_ARGS=(--enable-features=UseOzonePlatform --ozone-platform=x11)
fi

exec zypak-wrapper /app/extra/postman/postman "${EXTRA_ARGS[@]}" "$@"
