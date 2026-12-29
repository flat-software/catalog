#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

# Avoid C/POSIX LC_CTYPE breaking Intl number/date formatting in WebKitGTK.
is_c_locale() {
  case "$1" in
    C | C.* | POSIX) return 0 ;;
  esac
  return 1
}
if [ -n "${LANG:-}" ] && ! is_c_locale "$LANG"; then
  if is_c_locale "${LC_ALL:-}"; then
    export LC_ALL="$LANG"
  fi
  if is_c_locale "${LC_CTYPE:-}"; then
    export LC_CTYPE="$LANG"
  fi
fi

exec /app/bin/secret-portal-bridge-exec /app/libexec/wealthfolio "$@"
