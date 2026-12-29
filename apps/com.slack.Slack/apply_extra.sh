#!/bin/bash
set -euo pipefail

cd /app/extra
[ -f slack.deb ] || { echo "missing extra-data: slack.deb" >&2; exit 1; }

rm -rf stage slack
mkdir -p stage
bsdtar -xOf slack.deb 'data.tar*' | bsdtar --no-same-owner -xf - -C stage

[ -d stage/usr/lib/slack ] || { echo "missing usr/lib/slack in slack.deb" >&2; exit 1; }
mv stage/usr/lib/slack slack

# Disable upstream self-updater and clean up temporary archive files.
rm -rf stage slack.deb slack/resources/app-update.yml
chmod -R u+w,a+rX,a-s slack

if command -v patch-electron-desktop-filename >/dev/null 2>&1 && [ -f slack/resources/app.asar ]; then
  patch-electron-desktop-filename --desktop-filename com.slack.Slack --skip-integrity-check slack/resources/app.asar || true
fi

[ -x slack/slack ] || { echo "slack binary missing after unpack" >&2; exit 1; }
