#!/bin/sh
set -eu

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

# Disable ILSpy's built-in update notifier on first run so updates flow through Flatpak.
CONFIG_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/ICSharpCode"
CONFIG_FILE="$CONFIG_DIR/ILSpy.xml"
if [ ! -e "$CONFIG_FILE" ]; then
  mkdir -p "$CONFIG_DIR"
  cat > "$CONFIG_FILE" <<'EOF'
<?xml version="1.0" encoding="utf-8"?>
<ILSpy>
  <UpdateSettings>
    <AutomaticUpdateCheckEnabled>false</AutomaticUpdateCheckEnabled>
  </UpdateSettings>
</ILSpy>
EOF
fi

exec /app/lib/ilspy/ILSpy "$@"
