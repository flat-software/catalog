#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

export GDK_BACKEND="${GDK_BACKEND:-wayland,x11}"
export GTK_USE_PORTAL=1

# Disable Sublime Text's built-in update check on first launch so updates flow through Flatpak
USER_PKG_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/sublime-text/Packages/User"
PREFS_FILE="$USER_PKG_DIR/Preferences.sublime-settings"
if [ ! -f "$PREFS_FILE" ]; then
  mkdir -p "$USER_PKG_DIR"
  printf '{\n  "update_check": false\n}\n' > "$PREFS_FILE"
fi

exec /app/extra/sublime_text/sublime_text --fwdargv0 "$0" "$@"
