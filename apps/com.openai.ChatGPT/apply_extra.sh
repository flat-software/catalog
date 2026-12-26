#!/bin/bash
set -euo pipefail

extra_root="${EXTRA_ROOT:-/app/extra}"
cd "$extra_root"

deb="chatgpt.deb"
[ -f "$deb" ] || { echo "missing extra-data: $deb" >&2; exit 1; }

rm -rf stage chatgpt app.env
mkdir stage
bsdtar -xOf "$deb" 'data.tar*' | bsdtar --no-same-owner -xf - -C stage

asar="$(find stage -type f -name app.asar -print 2>/dev/null | head -n 1)"
[ -n "$asar" ] || { echo "no app.asar in $deb" >&2; exit 1; }
resources="$(dirname "$asar")"
appdir="$(dirname "$resources")"

app_bin=""
app_size=0
for f in "$appdir"/*; do
  [ -f "$f" ] && [ -x "$f" ] || continue
  case "${f##*/}" in
    *.so | *.so.* | *crashpad* | *sandbox*) continue ;;
  esac
  LC_ALL=C head -c 4 "$f" 2>/dev/null | grep -q 'ELF' || continue
  size="$(wc -c <"$f")"
  [ "$size" -gt "$app_size" ] || continue
  app_bin="$f"
  app_size="$size"
done
[ -n "$app_bin" ] || { echo "no Electron binary found in $appdir" >&2; exit 1; }
bin_name="${app_bin##*/}"

mv "$appdir" chatgpt
rm -f chatgpt/resources/app-update.yml
rm -rf stage "$deb"
chmod -R u+w,a+rX chatgpt

[ -x "chatgpt/$bin_name" ] || { echo "ChatGPT binary missing after unpack" >&2; exit 1; }
printf 'APP_BIN=%s\n' "$extra_root/chatgpt/$bin_name" > app.env
