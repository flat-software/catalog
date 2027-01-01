#!/bin/bash
set -euo pipefail

extra_root="${EXTRA_ROOT:-/app/extra}"
cd "$extra_root"

deb="paper-desktop.deb"
[ -f "$deb" ] || { echo "missing extra-data: $deb" >&2; exit 1; }

rm -rf stage paper
mkdir stage
bsdtar -xOf "$deb" 'data.tar*' | bsdtar --no-same-owner -xf - -C stage

[ -x stage/opt/Paper/paper-desktop ] || {
  echo "Paper Desktop binary not found in $deb" >&2
  exit 1
}

mv stage/opt/Paper paper
rm -f paper/resources/app-update.yml paper/resources/apparmor-profile paper/chrome-sandbox
rm -rf stage "$deb"
chmod -R u+w,a+rX,a-s paper

if command -v patch-electron-desktop-filename >/dev/null 2>&1 && [ -f paper/resources/app.asar ]; then
  patch-electron-desktop-filename --desktop-filename design.paper.Paper paper/resources/app.asar || true
fi

[ -x paper/paper-desktop ] || {
  echo "Paper Desktop binary missing after unpack" >&2
  exit 1
}
