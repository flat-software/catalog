#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

export CHROME_DESKTOP="dev.ardia.Ardia.desktop"

# Auto-seed sandbox-safe KeePassXC native messaging host manifest when absent.
# Talks directly to KeePassXC's dedicated runtime socket without flatpak-spawn.
config_root="${XDG_CONFIG_HOME:-$HOME/.var/app/${FLATPAK_ID:-dev.ardia.Ardia}/config}"
for hosts_dir in "$config_root/chromium/NativeMessagingHosts" "$config_root/ardia/NativeMessagingHosts"; do
  manifest="$hosts_dir/org.keepassxc.keepassxc_browser.json"
  if [[ ! -e "$manifest" ]]; then
    mkdir -p "$hosts_dir"
    cat >"$manifest" <<'EOF'
{
  "allowed_origins": [
    "chrome-extension://oboonakemofpalcgghocfoadofidjkkk/"
  ],
  "description": "KeePassXC integration with native messaging support (Flatpak socket bridge)",
  "name": "org.keepassxc.keepassxc_browser",
  "path": "/app/bin/ardia-keepassxc-proxy",
  "type": "stdio"
}
EOF
  fi
done

exec /app/lib/ardia/ardia-launch \
  --enable-features=DbusSecretPortal,SecretPortalKeyProviderUseForEncryption \
  "$@"
