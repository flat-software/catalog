#!/bin/bash
set -euo pipefail

extra_root="${EXTRA_ROOT:-/app/extra}"
cd "$extra_root"

[ -f votv.7z ] || { echo "missing extra-data: votv.7z" >&2; exit 1; }

rm -rf stage game
mkdir -p stage
/app/libexec/7z x -y -ostage votv.7z
mv stage game
rm -f votv.7z
chmod -R u+w,a+rX game

if ! find game -maxdepth 4 -iname 'VotV.exe' -type f | grep -q .; then
    echo "VotV.exe missing after archive extraction" >&2
    exit 1
fi
