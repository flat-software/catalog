#!/bin/bash
set -euo pipefail

cd /app/extra
[ -f upnote.deb ] || { echo "missing extra-data: upnote.deb" >&2; exit 1; }

rm -rf stage upnote
mkdir stage
bsdtar -xOf upnote.deb 'data.tar*' | bsdtar --no-same-owner -xf - -C stage

if [ -x /app/electron/electron ]; then
  # aarch64: stage only UpNote resources/ and inject official arm64 classic-level prebuild
  mkdir -p upnote
  mv stage/opt/UpNote/resources upnote/resources
  PREBUILD_DIR="upnote/resources/app.asar.unpacked/node_modules/classic-level/prebuilds/linux-arm64"
  mkdir -p "$PREBUILD_DIR"
  cp -f /app/lib/classic-level/linux-arm64/node.napi.armv8.node "$PREBUILD_DIR/node.napi.armv8.node"
else
  # x86_64: stage full upstream Electron tree
  mv stage/opt/UpNote upnote
fi

rm -rf stage upnote.deb upnote/resources/app-update.yml
chmod -R u+w,a+rX upnote

if command -v patch-electron-desktop-filename >/dev/null 2>&1; then
  patch-electron-desktop-filename upnote/resources/app.asar || true
fi
