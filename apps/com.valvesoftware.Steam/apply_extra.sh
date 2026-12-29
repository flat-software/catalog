#!/bin/bash
set -euo pipefail

cd /app/extra
[ -f steam-launcher.deb ] || { echo "missing extra-data: steam-launcher.deb" >&2; exit 1; }

rm -rf stage steam
mkdir -p stage
bsdtar -xOf steam-launcher.deb 'data.tar*' | bsdtar --no-same-owner -xf - -C stage

mv stage/usr/lib/steam /app/extra/steam
rm -rf stage steam-launcher.deb

chmod -R u+w,a+rX,a-s /app/extra/steam
chmod 755 /app/extra/steam/bin_steam.sh
