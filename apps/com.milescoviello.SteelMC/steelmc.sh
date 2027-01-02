#!/bin/sh
set -eu

export TMPDIR="${TMPDIR:-${XDG_RUNTIME_DIR:-/tmp}/app/${FLATPAK_ID:-com.milescoviello.SteelMC}}"
mkdir -p "$TMPDIR"

export STEELMC_NO_UPDATE_CHECK=1
export WINIT_UNIX_BACKEND="${WINIT_UNIX_BACKEND:-wayland}"

exec /app/libexec/steelmc "$@"
