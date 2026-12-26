#!/bin/bash
set -euo pipefail

cd /app/extra
rm -rf stage yaak
mkdir stage
bsdtar -xOf yaak.deb 'data.tar*' | bsdtar --no-same-owner -xf - -C stage
mv stage/usr yaak
rm -rf stage yaak.deb
chmod +x yaak/bin/yaak-app-client
