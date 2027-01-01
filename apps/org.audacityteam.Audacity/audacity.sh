#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

# Audacity 4 forces QT_QPA_PLATFORM=xcb unless AU_QT_QPA_PLATFORM is set.
# Run natively on Wayland for crisp HiDPI scaling and responsive menus.
export AU_QT_QPA_PLATFORM="${AU_QT_QPA_PLATFORM:-wayland}"
export QT_QPA_PLATFORM="${QT_QPA_PLATFORM:-wayland}"

export LADSPA_PATH="/app/extensions/Plugins/ladspa:/app/lib/ladspa"
export VST3_PATH="/app/extensions/Plugins/vst3"
export LV2_PATH="$HOME/.lv2:/app/extensions/Plugins/lv2:/app/lib/lv2"

exec /app/bin/audacity.bin "$@"
