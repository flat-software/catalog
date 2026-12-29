#!/bin/bash
set -euo pipefail

cd /app/extra
[ -f chrome.deb ] || { echo "missing extra-data: chrome.deb" >&2; exit 1; }

bsdtar -xOf chrome.deb 'data.tar*' | \
  bsdtar --no-same-owner -xf - \
    --strip-components=4 \
    --exclude='./opt/google/chrome/nacl*' \
    --exclude='./opt/google/chrome/cron*' \
    --exclude='./opt/google/chrome/apparmor.d*' \
    ./opt/google/chrome

rm -f chrome.deb
chmod -R u+w,a+rX,a-s /app/extra
test -x /app/extra/chrome
