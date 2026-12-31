#!/bin/bash

unset QT_PLUGIN_PATH
export FUSION_PLUGIN_PATH="/app/fusion/Frameworks"
export QT_AUTO_SCREEN_SCALE_FACTOR=1
export QT_QPA_PLATFORM=xcb

# Ensure persistent user data and profile directories exist.
mkdir -p "${HOME}/.fusion/BlackmagicDesign/Fusion"
mkdir -p "${XDG_DATA_HOME}/BlackmagicDesign/Fusion"

# Prefer discrete GPU automatically without breaking AMD/Intel systems.
if ldconfig -p | grep -q 'libGLX_nvidia\.so\.0.*x86-64'; then
  export __NV_PRIME_RENDER_OFFLOAD="${__NV_PRIME_RENDER_OFFLOAD:-1}"
  export __GLX_VENDOR_LIBRARY_NAME="${__GLX_VENDOR_LIBRARY_NAME:-nvidia}"
  export __VK_LAYER_NV_optimus="${__VK_LAYER_NV_optimus:-NVIDIA_only}"
elif [ -e /dev/dri/renderD129 ]; then
  export DRI_PRIME="${DRI_PRIME:-1}"
fi

# Flatpak GPU extensions provide versioned .so.1 libraries, while Fusion
# Studio and its plugins dlopen unversioned .so names for CUDA, OpenCL,
# NVML, and NVENC/NVDEC hardware acceleration.
NVIDIA_SYMLINK_DIR="${XDG_CACHE_HOME}/nvidia-symlinks"
mkdir -p "${NVIDIA_SYMLINK_DIR}"
for lib in libcuda libnvidia-ml libOpenCL libnvidia-encode libnvcuvid libnvidia-opticalflow; do
  REAL_LIB=$(ldconfig -p | awk -v lib="${lib}.so.1" '$1 == lib && /x86-64/ {print $NF; exit}')
  if [ -n "${REAL_LIB}" ]; then
    ln -sf "${REAL_LIB}" "${NVIDIA_SYMLINK_DIR}/${lib}.so"
  fi
done
export LD_LIBRARY_PATH="${NVIDIA_SYMLINK_DIR}${LD_LIBRARY_PATH:+:${LD_LIBRARY_PATH}}"

exec /app/fusion/Fusion "$@"
