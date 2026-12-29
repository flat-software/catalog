#!/bin/bash
set -euo pipefail

cd /app/extra
[ -f 1password.tar.gz ] || { echo "missing extra-data: 1password.tar.gz" >&2; exit 1; }

rm -rf 1password
mkdir -p 1password
tar --no-same-owner -xzf 1password.tar.gz --strip-components=1 -C 1password

# Disable upstream self-updater and strip host-only installer/SUID artifacts.
rm -f \
  1password/resources/app-update.yml \
  1password/after-install.sh \
  1password/after-remove.sh \
  1password/install.sh \
  1password/install_biometrics_policy.sh \
  1password.tar.gz

chmod -R u+w,a+rX,a-s 1password

if command -v patch-electron-desktop-filename >/dev/null 2>&1 && [ -f 1password/resources/app.asar ]; then
  patch-electron-desktop-filename 1password/resources/app.asar || true
fi
