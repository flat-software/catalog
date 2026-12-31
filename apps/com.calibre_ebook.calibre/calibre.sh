#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

export QT_QPA_PLATFORM="${QT_QPA_PLATFORM:-wayland}"
export QT_QPA_PLATFORMTHEME="${QT_QPA_PLATFORMTHEME:-xdgdesktopportal}"
unset CALIBRE_NO_NATIVE_FILEDIALOGS
export SSL_CERT_DIR="${SSL_CERT_DIR:-/etc/ssl/certs}"
export OPENSSL_CONF="${OPENSSL_CONF:-/dev/null}"

prog="$(basename "$0")"
case "$prog" in
  calibre|ebook-viewer|ebook-edit|lrfviewer)
    ;;
  *)
    prog="calibre"
    ;;
esac

if [ "$prog" = "calibre" ]; then
  config_root="${XDG_CONFIG_HOME:-$HOME/.config}/calibre"
  if [ ! -f "$config_root/global.py.json" ]; then
    has_lib_or_info=0
    for arg in "$@"; do
      case "$arg" in
        --with-library|--with-library=*|-h|--help|--version)
          has_lib_or_info=1
          break
          ;;
      esac
    done
    if [ "$has_lib_or_info" -eq 0 ]; then
      mkdir -p "$HOME/Calibre Library"
      exec /app/lib/calibre/calibre --with-library "$HOME/Calibre Library" "$@"
    fi
  fi
fi

exec "/app/lib/calibre/$prog" "$@"
