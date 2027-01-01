#!/bin/sh
set -eu

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

export XDG_STATE_HOME="${XDG_STATE_HOME:-$XDG_DATA_HOME/state}"
mkdir -p "$XDG_STATE_HOME"

# Disable Conveyor update repository metadata; updates are handled by Flatpak.
export _JAVA_OPTIONS="${_JAVA_OPTIONS:+$_JAVA_OPTIONS }-Dapp.repositoryUrl="

exec /app/bin/secret-portal-bridge-exec /app/lib/tasks-org/bin/tasks-org "$@"
