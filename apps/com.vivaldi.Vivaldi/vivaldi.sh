#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

# Setup an alternative libffmpeg to handle proprietary media formats inside the sandbox
VIVALDI_VERSION_SHORT="8.3"
FFMPEG_VERSIONS="8.3-153-S-20260918 8.3-156-Z-20261017 8.2-152-Z-20260918"
FFMPEG_FOUND="NO"

data_home="${XDG_DATA_HOME:-$HOME/.local/share}"
mkdir -p "$data_home"

if [ ! -e "$data_home/vivaldi-update-ffmpeg-checked-$VIVALDI_VERSION_SHORT" ]; then
  rm -f "$data_home/vivaldi-update-ffmpeg-checked-"*
  timeout 3s /app/extra/update-ffmpeg --user >/dev/null 2>&1 || true
  touch "$data_home/vivaldi-update-ffmpeg-checked-$VIVALDI_VERSION_SHORT"
fi

for FFMPEG_VERSION_CANDIDATE in $FFMPEG_VERSIONS; do
  candidate_lib="$data_home/vivaldi-extra-libs/media-codecs-$FFMPEG_VERSION_CANDIDATE/libffmpeg.so"
  if [ -e "$candidate_lib" ]; then
    export LD_PRELOAD="${LD_PRELOAD:+${LD_PRELOAD}:}$candidate_lib"
    FFMPEG_FOUND="YES"
    break
  fi
done

if [ "$FFMPEG_FOUND" = "NO" ]; then
  nohup /app/extra/update-ffmpeg --user >/dev/null 2>&1 &
fi

# Detect distro and distro version for Vivaldi's system info helpers
ID=""
VERSION_ID=""
OS_RELEASE_FILE=""
if [ -r /etc/os-release ]; then
  OS_RELEASE_FILE="/etc/os-release"
elif [ -r /usr/lib/os-release ]; then
  OS_RELEASE_FILE="/usr/lib/os-release"
fi

if [ -n "$OS_RELEASE_FILE" ]; then
  while IFS='=' read -r osreleasekey osreleasevalue; do
    case "$osreleasekey" in
      ''|'#'*)
        continue
        ;;
      ID)
        ID="${osreleasevalue%\"}"
        ID="${ID#\"}"
        ID="${ID%\'}"
        ID="${ID#\'}"
        ;;
      VERSION_ID)
        VERSION_ID="${osreleasevalue%\"}"
        VERSION_ID="${VERSION_ID#\"}"
        VERSION_ID="${VERSION_ID%\'}"
        VERSION_ID="${VERSION_ID#\'}"
        ;;
    esac
  done < "$OS_RELEASE_FILE"
fi

[ -z "${ID:-}" ] && ID="linux"
[ -z "${VERSION_ID:-}" ] && VERSION_ID="$(uname -r | tr -cd 'A-Za-z0-9._-' | tr 'A-Z' 'a-z')"

export VIVALDI_DISTRO_NAME="$ID"
export VIVALDI_DISTRO_VERSION_NUMBER="$VERSION_ID"

exec cobalt --ozone-platform-hint=auto --no-default-browser-check "$@"
