#!/usr/bin/env bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

export QT_QPA_PLATFORM=wayland

# Updates are managed by Flatpak; disable built-in update checks on first launch.
PROFILE_CONFIG_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/Ladybird/Profiles/default"
SETTINGS_FILE="$PROFILE_CONFIG_DIR/Settings.json"
if [ ! -e "$SETTINGS_FILE" ]; then
  mkdir -p "$PROFILE_CONFIG_DIR"
  cat > "$SETTINGS_FILE" <<'EOF'
{
  "backgroundNetworking": {
    "features": {
      "updateChecks": false
    }
  }
}
EOF
fi

exec /app/bin/secret-portal-bridge-exec /app/ladybird/usr/bin/ladybird "$@"
