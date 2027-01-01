#!/bin/bash
set -euo pipefail

extra_root="${EXTRA_ROOT:-/app/extra}"
cd "$extra_root"

[ -f positron.deb ] || { echo "missing extra-data: positron.deb" >&2; exit 1; }

rm -rf stage positron
mkdir -p stage
bsdtar -xOf positron.deb 'data.tar*' | bsdtar --no-same-owner -xf - -C stage

[ -d stage/usr/share/positron ] || { echo "Positron directory missing in deb payload" >&2; exit 1; }
mv stage/usr/share/positron positron

# Disable upstream self-updater and remove archive and SUID chrome-sandbox
rm -rf stage positron.deb positron/resources/app-update.yml positron/chrome-sandbox

# Patch app.asar desktop filename if upstream ever switches to ASAR packaging
if [ -f positron/resources/app.asar ] && command -v patch-electron-desktop-filename >/dev/null 2>&1; then
  patch-electron-desktop-filename --desktop-filename co.posit.positron positron/resources/app.asar
fi

# Point desktopName to our Flatpak desktop ID for Wayland app_id matching
if [ -f positron/resources/app/package.json ]; then
  sed -i 's/"desktopName"[[:space:]]*:[[:space:]]*"[^"]*"/"desktopName": "co.posit.positron.desktop"/' \
    positron/resources/app/package.json
fi

# Remove updateUrl and set linuxDesktopName in product.json so updates stay managed by Flatpak
if [ -f positron/resources/app/product.json ] && command -v python3 >/dev/null 2>&1; then
  python3 - <<'EOF'
import json
from pathlib import Path
p = Path("positron/resources/app/product.json")
data = json.loads(p.read_text(encoding="utf-8"))
data.pop("updateUrl", None)
data["linuxDesktopName"] = "co.posit.positron"
p.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
EOF
fi

chmod -R u+w,a+rX,a-s positron

[ -x positron/positron ] || { echo "Positron binary missing after unpack" >&2; exit 1; }
