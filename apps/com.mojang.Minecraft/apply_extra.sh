#!/bin/bash
set -euo pipefail

cd /app/extra
[ -f Minecraft.deb ] || { echo "missing extra-data: Minecraft.deb" >&2; exit 1; }

rm -rf stage minecraft-launcher
mkdir -p stage minecraft-launcher
bsdtar -xOf Minecraft.deb 'data.tar*' | bsdtar --no-same-owner -xf - -C stage

[ -f stage/usr/bin/minecraft-launcher ] || { echo "missing usr/bin/minecraft-launcher in Minecraft.deb" >&2; exit 1; }
mv stage/usr/bin/minecraft-launcher minecraft-launcher/minecraft-launcher

rm -rf stage Minecraft.deb
chmod 755 minecraft-launcher minecraft-launcher/minecraft-launcher

[ -x minecraft-launcher/minecraft-launcher ] || { echo "minecraft-launcher binary missing after unpack" >&2; exit 1; }
