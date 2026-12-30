#!/bin/bash
set -euo pipefail

extra_root="${EXTRA_ROOT:-/app/extra}"
cd "$extra_root"

[ -f lmstudio.AppImage ] || { echo "missing extra-data: lmstudio.AppImage" >&2; exit 1; }

# Compute exact SquashFS offset (end of 64-bit ELF section header table).
OFFSET="$(python3 -c '
import struct
with open("lmstudio.AppImage", "rb") as f:
    hdr = f.read(64)
e_shoff = struct.unpack_from("<Q", hdr, 40)[0]
e_shentsize, e_shnum = struct.unpack_from("<HH", hdr, 58)
print(e_shoff + e_shentsize * e_shnum)
')"

rm -rf lmstudio
/app/bin/unsquashfs -f -no-progress -no-xattrs -o "$OFFSET" -d lmstudio lmstudio.AppImage

# Disable upstream self-updater and clean up downloaded installer
rm -f lmstudio/resources/app-update.yml lmstudio.AppImage

# Point desktopName to our Flatpak desktop ID for Wayland app_id matching
if [ -f lmstudio/resources/app/package.json ]; then
  sed -i 's/"desktopName"[[:space:]]*:[[:space:]]*"[^"]*"/"desktopName": "ai.lmstudio.LMStudio.desktop"/' \
    lmstudio/resources/app/package.json
fi

if [ -f lmstudio/resources/app.asar ] && command -v patch-electron-desktop-filename >/dev/null 2>&1; then
  patch-electron-desktop-filename --desktop-filename ai.lmstudio.LMStudio lmstudio/resources/app.asar || true
fi

chmod -R u+w,a+rX,a-s lmstudio

[ -x lmstudio/lm-studio ] || { echo "LM Studio binary missing after unpack" >&2; exit 1; }
