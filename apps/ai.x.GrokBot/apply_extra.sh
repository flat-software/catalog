#!/bin/bash
set -euo pipefail

extra_root="${EXTRA_ROOT:-/app/extra}"
cd "$extra_root"

deb="grok-bot.deb"
[ -f "$deb" ] || { echo "missing extra-data: $deb" >&2; exit 1; }

rm -rf stage grok-bot
mkdir stage
bsdtar -xOf "$deb" 'data.tar*' | bsdtar --no-same-owner -xf - -C stage

[ -x "stage/opt/Grok Bot/grok-bot" ] || {
  echo "Grok Bot binary not found in $deb" >&2
  exit 1
}

mv "stage/opt/Grok Bot" grok-bot
rm -f grok-bot/resources/app-update.yml grok-bot/chrome-sandbox
rm -rf stage "$deb"
chmod -R u+w,a+rX grok-bot

[ -x grok-bot/grok-bot ] || {
  echo "Grok Bot binary missing after unpack" >&2
  exit 1
}
