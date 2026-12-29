#!/bin/bash
set -euo pipefail

extra_root="${EXTRA_ROOT:-/app/extra}"
cd "$extra_root"

[ -f code.tar.gz ] || { echo "missing extra-data: code.tar.gz" >&2; exit 1; }

rm -rf vscode
mkdir -p vscode
tar --no-same-owner --strip-components=1 -xzf code.tar.gz -C vscode

# Disable upstream self-updater and strip archive / SUID bits
rm -f vscode/resources/app-update.yml code.tar.gz

# Point desktopName to our Flatpak desktop ID for Wayland app_id matching
if [ -f vscode/resources/app/package.json ]; then
  sed -i 's/"desktopName"[[:space:]]*:[[:space:]]*"[^"]*"/"desktopName": "com.visualstudio.code.desktop"/' \
    vscode/resources/app/package.json
fi

# Remove updateUrl from product.json so updates stay managed by Flatpak
if [ -f vscode/resources/app/product.json ] && command -v python3 >/dev/null 2>&1; then
  python3 - <<'EOF'
import json
from pathlib import Path
p = Path("vscode/resources/app/product.json")
data = json.loads(p.read_text(encoding="utf-8"))
data.pop("updateUrl", None)
p.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
EOF
fi

chmod -R u+w,a+rX,a-s vscode

[ -x vscode/code ] || { echo "Visual Studio Code binary missing after unpack" >&2; exit 1; }
