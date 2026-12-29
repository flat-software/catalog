#!/bin/bash
set -euo pipefail

extra_root="${EXTRA_ROOT:-/app/extra}"
cd "$extra_root"

[ -f sublime.tar.xz ] || { echo "missing extra-data: sublime.tar.xz" >&2; exit 1; }

rm -rf extract sublime_text
mkdir -p extract
tar --no-same-owner -xJf sublime.tar.xz -C extract

[ -d extract/sublime_text ] || { echo "Sublime Text directory missing in archive" >&2; exit 1; }
mv extract/sublime_text sublime_text
rm -rf extract sublime.tar.xz
chmod -R u+w,a+rX sublime_text

[ -x sublime_text/sublime_text ] || { echo "Sublime Text binary missing after unpack" >&2; exit 1; }
