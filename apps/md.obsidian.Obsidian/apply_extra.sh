#!/bin/bash
set -euo pipefail

extra_root="${EXTRA_ROOT:-/app/extra}"
cd "$extra_root"

[ -f obsidian.tar.gz ] || { echo "missing extra-data: obsidian.tar.gz" >&2; exit 1; }

rm -rf obsidian
mkdir -p obsidian
tar --no-same-owner --strip-components=1 -xzf obsidian.tar.gz -C obsidian
rm -f obsidian/resources/app-update.yml obsidian.tar.gz
chmod -R u+w,a+rX obsidian

[ -x obsidian/obsidian ] || { echo "Obsidian binary missing after unpack" >&2; exit 1; }
