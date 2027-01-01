#!/bin/bash
set -euo pipefail

if [ -z "${TMPDIR:-}" ]; then
  if [ -n "${XDG_RUNTIME_DIR:-}" ]; then
    export TMPDIR="$XDG_RUNTIME_DIR/app/${FLATPAK_ID:-org.blender.Blender}"
  else
    export TMPDIR="/tmp"
  fi
fi
mkdir -p "$TMPDIR"
export TMP="$TMPDIR"
export TEMP="$TMPDIR"

export LD_LIBRARY_PATH="/app/lib:/app/lib/GL/default/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"

if [ -d /app/lib/python3.14/site-packages ]; then
  export PYTHONPATH="/app/lib/python3.14/site-packages${PYTHONPATH:+:$PYTHONPATH}"
fi

ARCH_TRIPLET="$(uname -m)-linux-gnu"
if [ -z "${VK_ICD_FILENAMES:-}" ]; then
  if [ -d /app/lib/GL/vulkan/icd.d ] && compgen -G "/app/lib/GL/vulkan/icd.d/*.json" >/dev/null; then
    export VK_ICD_FILENAMES="/app/lib/GL/vulkan/icd.d"
  elif [ -d "/usr/lib/${ARCH_TRIPLET}/GL/vulkan/icd.d" ]; then
    export VK_ICD_FILENAMES="/usr/lib/${ARCH_TRIPLET}/GL/vulkan/icd.d"
  fi
fi

exec /app/blender/blender "$@"
