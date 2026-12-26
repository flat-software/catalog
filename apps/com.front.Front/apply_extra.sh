#!/bin/bash
set -euo pipefail

cd /app/extra
[ -f front.AppImage ] || { echo "missing extra-data: front.AppImage" >&2; exit 1; }

# Compute exact SquashFS offset (end of 64-bit ELF section header table).
OFFSET="$(python3 -c '
import struct
with open("front.AppImage", "rb") as f:
    hdr = f.read(64)
e_shoff = struct.unpack_from("<Q", hdr, 40)[0]
e_shentsize, e_shnum = struct.unpack_from("<HH", hdr, 58)
print(e_shoff + e_shentsize * e_shnum)
')"

rm -rf front
if [ -x /app/electron/electron ]; then
  # aarch64: extract only Front resources/ and run on native arm64 Electron
  /app/bin/unsquashfs -f -no-progress -no-xattrs -o "$OFFSET" -d front front.AppImage resources
  for stub_target in \
    front/resources/app.asar.unpacked/node_modules/@bugsnag/plugin-electron-app/build/Release/bugsnag_plugin_electron_app_bindings.node \
    front/resources/app.asar.unpacked/node_modules/@bugsnag/plugin-electron-client-state-persistence/build/Release/bugsnag_pecsp_bindings.node; do
    if [ -e "$stub_target" ]; then
      cp -f /app/lib/bugsnag-stub.node "$stub_target"
    fi
  done
else
  # x86_64: extract full upstream Electron AppImage
  /app/bin/unsquashfs -f -no-progress -no-xattrs -o "$OFFSET" -d front front.AppImage
fi

rm -f front/resources/app-update.yml front.AppImage
chmod -R u+w,a+rX front

if command -v patch-electron-desktop-filename >/dev/null 2>&1; then
  patch-electron-desktop-filename front/resources/app.asar || true
fi
