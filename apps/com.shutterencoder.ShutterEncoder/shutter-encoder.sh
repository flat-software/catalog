#!/bin/bash
set -euo pipefail

# Per-app temporary directory inside the sandbox
export TMPDIR="${TMPDIR:-${XDG_RUNTIME_DIR:-/tmp}/app/${FLATPAK_ID:-com.shutterencoder.ShutterEncoder}}"
mkdir -p "$TMPDIR"

# Persistent config/presets directory inside XDG_CONFIG_HOME
CONFIG_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/Shutter Encoder"
mkdir -p "$CONFIG_DIR"

# Dedicated app-owned fallback output folder for read-only portal single-file mounts
VIDEOS_DIR="$(xdg-user-dir VIDEOS 2>/dev/null || echo "$HOME/Videos")"
export SHUTTER_DEFAULT_OUTPUT="${VIDEOS_DIR}/ShutterEncoder"

export JAVA_HOME="/app/jre"
export PATH="/app/bin:/app/jre/bin:${PATH:-/usr/bin:/bin}"

exec /app/jre/bin/java \
  -Djava.io.tmpdir="$TMPDIR" \
  -Dawt.useSystemAAFontSettings=on \
  -Dswing.aatext=true \
  -Dsun.java2d.xrender=true \
  -jar "/app/share/shutter-encoder/Shutter Encoder.jar" \
  "$@"
