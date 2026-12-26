#!/bin/bash
set -euo pipefail

cd /app/extra
[ -f beeper.AppImage ] || { echo "missing extra-data: beeper.AppImage" >&2; exit 1; }

OFFSET="$(python3 -c '
import struct
with open("beeper.AppImage", "rb") as f:
    hdr = f.read(64)
e_shoff = struct.unpack_from("<Q", hdr, 40)[0]
e_shentsize, e_shnum = struct.unpack_from("<HH", hdr, 58)
print(e_shoff + e_shentsize * e_shnum)
')"

rm -rf beeper launcher
/app/bin/unsquashfs -f -no-progress -no-xattrs -o "$OFFSET" -d beeper beeper.AppImage
rm -f beeper/resources/app-update.yml beeper.AppImage
chmod -R u+w,a+rX beeper

LAUNCHER="$(find beeper -maxdepth 1 -type f -executable ! -name 'AppRun' ! -name '*.so*' ! -name 'chrome-sandbox' ! -name 'chrome_crashpad_handler' | head -n 1)"
test -x "$LAUNCHER"
basename "$LAUNCHER" > launcher

if command -v patch-electron-desktop-filename >/dev/null 2>&1; then
  patch-electron-desktop-filename beeper/resources/app.asar || true
fi
