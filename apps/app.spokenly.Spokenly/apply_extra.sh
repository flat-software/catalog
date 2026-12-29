#!/bin/bash
set -euo pipefail

cd /app/extra
[ -f spokenly.deb ] || { echo "missing extra-data: spokenly.deb" >&2; exit 1; }

rm -rf stage spokenly
mkdir -p stage
bsdtar -xOf spokenly.deb 'data.tar*' | bsdtar --no-same-owner -xf - -C stage
mv stage/usr spokenly
rm -rf stage spokenly/lib/udev spokenly.deb

chmod -R u+w,a+rX,a-s spokenly
test -x spokenly/bin/spokenly
