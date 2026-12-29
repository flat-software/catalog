#!/bin/bash
set -euo pipefail

cd /app/extra
[ -f Postman.tar.gz ] || { echo "missing extra-data: Postman.tar.gz" >&2; exit 1; }

rm -rf stage postman
mkdir -p stage
tar --no-same-owner -xzf Postman.tar.gz -C stage

mv stage/Postman/app /app/extra/postman

# Disable upstream self-updater configs and remove archive/staging artifacts.
rm -rf stage Postman.tar.gz /app/extra/postman/resources/app-update.yml

chmod -R u+w,a+rX,a-s /app/extra/postman
