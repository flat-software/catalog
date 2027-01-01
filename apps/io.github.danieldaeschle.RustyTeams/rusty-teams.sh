#!/bin/sh
set -eu
export RUSTY_TEAMS_DISABLE_UPDATES=1
export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"
exec /app/bin/secret-portal-bridge-exec /app/lib/rusty-teams/teams "$@"
