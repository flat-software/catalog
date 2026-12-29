#!/bin/bash
set -euo pipefail

cd /app/extra
[ -f spotify.deb ] || { echo "missing extra-data: spotify.deb" >&2; exit 1; }

rm -rf stage spotify
mkdir -p stage
bsdtar -xOf spotify.deb 'data.tar*' | bsdtar --no-same-owner -xf - -C stage

[ -d stage/usr/share/spotify ] || { echo "missing usr/share/spotify in spotify.deb" >&2; exit 1; }
mv stage/usr/share/spotify spotify

rm -rf stage spotify.deb spotify/apt-keys spotify/spotify.desktop
chmod -R u+w,a+rX,a-s spotify

[ -x spotify/spotify ] || { echo "spotify binary missing after unpack" >&2; exit 1; }
