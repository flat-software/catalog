#!/usr/bin/env bash
set -euo pipefail

# Disable built-in update pings and usage counters on first run so all updates
# are handled cleanly through Flatpak.
data_dir="${HOME}/Transfuse"
mkdir -p "${data_dir}"
if [ ! -e "${data_dir}/.updates" ]; then
  printf 'off\n' > "${data_dir}/.updates"
fi
if [ ! -e "${data_dir}/.usage" ]; then
  printf 'off\n' > "${data_dir}/.usage"
fi

exec /app/lib/transfuse/transfuse "$@"
