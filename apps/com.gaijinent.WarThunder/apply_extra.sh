#!/bin/bash
set -euo pipefail

mkdir -p /app/extra/tmp
tar --no-same-owner -xzf /app/extra/wt.tar.gz -C /app/extra/tmp WarThunder/launcherr.dat
bsdtar --no-same-owner -xf /app/extra/tmp/WarThunder/launcherr.dat -C /app/extra version.txt
rm -rf /app/extra/tmp
