#!/bin/bash
set -euo pipefail

extra_root="${EXTRA_ROOT:-/app/extra}"
cd "$extra_root"

deb="antigravity-app.deb"
[ -f "$deb" ] || { echo "missing extra-data: $deb" >&2; exit 1; }

rm -rf stage antigravity
mkdir -p stage
bsdtar -xOf "$deb" 'data.tar*' | bsdtar --no-same-owner -xf - -C stage

[ -d stage/opt/Antigravity ] || {
  echo "Antigravity directory missing in $deb" >&2
  exit 1
}

mv stage/opt/Antigravity antigravity

# Remove upstream auto-updater config, AppArmor profile, SUID helper, and staging archive
rm -rf stage "$deb" \
  antigravity/resources/app-update.yml \
  antigravity/resources/apparmor-profile \
  antigravity/chrome-sandbox

# Patch app.asar desktopName so Wayland app_id and dock icon matching resolve to com.google.Antigravity
if [ -f antigravity/resources/app.asar ] && command -v patch-electron-desktop-filename >/dev/null 2>&1; then
  patch-electron-desktop-filename --desktop-filename com.google.Antigravity antigravity/resources/app.asar
fi

chmod -R u+w,a+rX,a-s antigravity

[ -x antigravity/antigravity-app ] || {
  echo "Antigravity binary missing after unpack" >&2
  exit 1
}

[ -x antigravity/resources/bin/language_server ] || {
  echo "Antigravity language_server binary missing after unpack" >&2
  exit 1
}
