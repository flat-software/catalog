#!/bin/bash
set -euo pipefail

extra_root="${EXTRA_ROOT:-/app/extra}"
cd "$extra_root"

deb="claude-desktop.deb"
[ -f "$deb" ] || { echo "missing extra-data: $deb" >&2; exit 1; }

rm -rf stage claude-desktop
mkdir stage
bsdtar -xOf "$deb" 'data.tar*' | bsdtar --no-same-owner -xf - -C stage

[ -x stage/usr/lib/claude-desktop/claude-desktop ] || {
  echo "Claude Desktop binary not found in $deb" >&2
  exit 1
}

mv stage/usr/lib/claude-desktop claude-desktop
rm -f claude-desktop/resources/app-update.yml
rm -rf stage "$deb"
chmod -R u+w,a+rX claude-desktop

[ -x claude-desktop/claude-desktop ] || {
  echo "Claude Desktop binary missing after unpack" >&2
  exit 1
}
