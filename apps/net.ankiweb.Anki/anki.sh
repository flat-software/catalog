#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

export QT_QPA_PLATFORM="${QT_QPA_PLATFORM:-wayland}"
export ANKI_WAYLAND="${ANKI_WAYLAND:-1}"
export QT_SCALE_FACTOR_ROUNDING_POLICY="${QT_SCALE_FACTOR_ROUNDING_POLICY:-round}"
export QTWEBENGINEPROCESS_PATH="${QTWEBENGINEPROCESS_PATH:-/app/bin/QtWebEngineProcess}"
export IBUS_USE_PORTAL="${IBUS_USE_PORTAL:-1}"
export PATH="/app/bin:/usr/bin:/app/texlive/bin/x86_64-linux:/app/texlive/bin/aarch64-linux:${PATH:-}"

exec /app/bin/anki.bin "$@"
