#!/bin/bash
set -euo pipefail

extra_root="${EXTRA_ROOT:-/app/extra}"
cd "$extra_root"

[ -f capacities.AppImage ] || { echo "missing extra-data: capacities.AppImage" >&2; exit 1; }

# Compute exact SquashFS offset (end of 64-bit ELF section header table).
OFFSET="$(python3 -c '
import struct
with open("capacities.AppImage", "rb") as f:
    hdr = f.read(64)
e_shoff = struct.unpack_from("<Q", hdr, 40)[0]
e_shentsize, e_shnum = struct.unpack_from("<HH", hdr, 58)
print(e_shoff + e_shentsize * e_shnum)
')"

rm -rf capacities launcher
/app/bin/unsquashfs -f -no-progress -no-xattrs -o "$OFFSET" -d capacities capacities.AppImage
rm -f capacities/resources/app-update.yml capacities.AppImage
chmod -R u+w,a+rX,a-s capacities

LAUNCHER="$(find capacities -maxdepth 1 -type f -executable ! -name 'AppRun' ! -name '*.so*' ! -name 'chrome-sandbox' ! -name 'chrome_crashpad_handler' | head -n 1)"
test -x "$LAUNCHER"
basename "$LAUNCHER" > launcher

if command -v patch-electron-desktop-filename >/dev/null 2>&1; then
  patch-electron-desktop-filename capacities/resources/app.asar || true
fi
