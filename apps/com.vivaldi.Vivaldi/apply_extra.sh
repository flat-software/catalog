#!/bin/bash
set -euo pipefail

cd /app/extra
[ -f vivaldi.deb ] || { echo "missing extra-data: vivaldi.deb" >&2; exit 1; }

bsdtar -xOf vivaldi.deb 'data.tar*' | \
  bsdtar --no-same-owner -xf - \
    --strip-components=3 \
    --exclude='./opt/vivaldi/cron*' \
    --exclude='./opt/vivaldi/apparmor.d*' \
    ./opt/vivaldi

rm -f vivaldi.deb
mv /app/extra/vivaldi-bin /app/extra/vivaldi
install -Dm755 /app/bin/stub_sandbox /app/extra/vivaldi-sandbox
sed -i 's,HOME/.local/lib/vivaldi,XDG_DATA_HOME/vivaldi-extra-libs,' /app/extra/update-ffmpeg
chmod -R u+w,a+rX,a-s /app/extra
test -x /app/extra/vivaldi
