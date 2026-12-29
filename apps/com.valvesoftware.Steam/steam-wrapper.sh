#!/bin/bash
set -euo pipefail

cd "${HOME}"

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

# Ensure timezone is populated inside the sandbox when TZ is unset.
if [ -z "${TZ:-}" ] && [ -r /etc/timezone ]; then
  tz_val="$(tr -d '\r\n' < /etc/timezone)"
  if [ -n "$tz_val" ] && [ -e "/usr/share/zoneinfo/$tz_val" ]; then
    export TZ="$tz_val"
  fi
fi

# Expose any installed VulkanLayer extension binaries (e.g., MangoHud, vkBasalt).
if [ -d /usr/lib/extensions/vulkan ]; then
  for ext_bin in /usr/lib/extensions/vulkan/*/bin; do
    if [ -d "$ext_bin" ]; then
      export PATH="${PATH}:${ext_bin}"
    fi
  done
fi

# Verify 32-bit compatibility runtime is mounted before launching Steam.
if [ ! -e /app/lib/i386-linux-gnu/ld-linux.so.2 ]; then
  echo "Warning: org.freedesktop.Platform.Compat.i386 is not mounted; run 'flatpak update' to install 32-bit Steam dependencies." >&2
fi

exec /app/extra/steam/bin_steam.sh -no-cef-sandbox "$@"
