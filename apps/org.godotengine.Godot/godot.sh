#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

has_display_driver=0
for arg in "$@"; do
  case "$arg" in
    --display-driver|--display-driver=*|--headless|--help|-h|--version)
      has_display_driver=1
      break
      ;;
  esac
done

if [ "$has_display_driver" -eq 0 ]; then
  set -- --display-driver wayland "$@"
fi

exec /app/libexec/godot-bin "$@"
