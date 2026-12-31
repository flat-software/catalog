#!/bin/bash
set -euo pipefail

# Raise the open-file limit when low so Zotero can copy bundled translators and styles cleanly
cur_nofile="$(ulimit -n 2>/dev/null || echo 0)"
if [ "$cur_nofile" != "unlimited" ] && [ "${cur_nofile:-0}" -lt 4096 ] 2>/dev/null; then
  ulimit -n 4096 2>/dev/null || true
fi

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

# Preserve standard Zotero profile behavior and enable Wayland + portal file pickers
export MOZ_ALLOW_DOWNGRADE=1
export MOZ_LEGACY_PROFILES=1
export MOZ_ENABLE_WAYLAND=1
export MOZ_DBUS_REMOTE=1
export MOZ_APP_REMOTINGNAME=org.zotero.Zotero
export GTK_USE_PORTAL=1

exec /app/lib/zotero/zotero-bin -app /app/lib/zotero/app/application.ini "$@"
