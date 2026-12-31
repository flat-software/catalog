#!/bin/bash

export BMD_RESOLVE_CONFIG_DIR="${XDG_CONFIG_HOME}"
export BMD_RESOLVE_LICENSE_DIR="${XDG_DATA_HOME}/license"
export BMD_RESOLVE_LOGS_DIR="${XDG_DATA_HOME}/logs"
export QT_AUTO_SCREEN_SCALE_FACTOR=1
export QT_QPA_PLATFORM=xcb

# Pre-create writable directories Resolve expects.
mkdir -p "${XDG_DATA_HOME}/logs/LogArchive"
mkdir -p "${XDG_DATA_HOME}/license"

# Prefer discrete GPU automatically without breaking AMD/Intel systems.
if ldconfig -p | grep -q 'libGLX_nvidia\.so\.0.*x86-64'; then
  export __NV_PRIME_RENDER_OFFLOAD="${__NV_PRIME_RENDER_OFFLOAD:-1}"
  export __GLX_VENDOR_LIBRARY_NAME="${__GLX_VENDOR_LIBRARY_NAME:-nvidia}"
  export __VK_LAYER_NV_optimus="${__VK_LAYER_NV_optimus:-NVIDIA_only}"
elif [ -e /dev/dri/renderD129 ]; then
  export DRI_PRIME="${DRI_PRIME:-1}"
fi

# The flatpak NVIDIA GL extension provides versioned .so.1 symlinks but
# not the unversioned .so symlinks that Resolve needs to dlopen NVENC
# libraries for H.264/H.265 encoding in the Deliver page.
NVIDIA_SYMLINK_DIR="${XDG_CACHE_HOME}/nvidia-symlinks"
mkdir -p "${NVIDIA_SYMLINK_DIR}"
for lib in libnvidia-encode libnvcuvid libnvidia-opticalflow; do
  REAL_LIB=$(ldconfig -p | awk -v lib="${lib}.so.1" '$1 == lib && /x86-64/ {print $NF; exit}')
  if [ -n "${REAL_LIB}" ]; then
    ln -sf "${REAL_LIB}" "${NVIDIA_SYMLINK_DIR}/${lib}.so"
  fi
done
export LD_LIBRARY_PATH="${NVIDIA_SYMLINK_DIR}${LD_LIBRARY_PATH:+:${LD_LIBRARY_PATH}}"

# Bridge /app/Extras (build-time symlink to /var/tmp/resolve-extras) to a
# persistent per-user location so optional component downloads survive
# across launches.
mkdir -p "${XDG_DATA_HOME}/Extras"
ln -sfn "${XDG_DATA_HOME}/Extras" /var/tmp/resolve-extras

case "${1:-}" in
  --raw-player)
    shift
    exec /app/BlackmagicRAWPlayer/BlackmagicRAWPlayer "$@"
    ;;
  --raw-speedtest)
    shift
    exec /app/BlackmagicRAWSpeedTest/BlackmagicRAWSpeedTest "$@"
    ;;
  --panels-setup)
    shift
    exec "/app/DaVinci Control Panels Setup/DaVinci Control Panels Setup" "$@"
    ;;
  *)
    exec /app/bin/resolve "$@"
    ;;
esac
