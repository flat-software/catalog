#!/bin/bash
set -euo pipefail

extra_root="${EXTRA_ROOT:-/app/extra}"
cd "$extra_root"

[ -f cursor.deb ] || { echo "missing extra-data: cursor.deb" >&2; exit 1; }

rm -rf stage cursor
mkdir -p stage
bsdtar -xOf cursor.deb 'data.tar*' | bsdtar --no-same-owner -xf - -C stage

[ -d stage/usr/share/cursor ] || { echo "Cursor directory missing in deb payload" >&2; exit 1; }
mv stage/usr/share/cursor cursor

# Disable upstream self-updater and clean temporary files
rm -rf stage cursor.deb cursor/resources/app-update.yml

# Point desktopName to our Flatpak desktop ID for Wayland app_id matching
if [ -f cursor/resources/app/package.json ]; then
  sed -i 's/"desktopName"[[:space:]]*:[[:space:]]*"[^"]*"/"desktopName": "com.cursor.Cursor.desktop"/' \
    cursor/resources/app/package.json
fi

# Remove updateUrl from product.json so updates stay managed by Flatpak
if [ -f cursor/resources/app/product.json ] && command -v python3 >/dev/null 2>&1; then
  python3 - <<'EOF'
import json
from pathlib import Path
p = Path("cursor/resources/app/product.json")
data = json.loads(p.read_text(encoding="utf-8"))
data.pop("updateUrl", None)
p.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
EOF
fi

chmod -R u+w,a+rX,a-s cursor

[ -x cursor/cursor ] || { echo "Cursor binary missing after unpack" >&2; exit 1; }
