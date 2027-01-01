#!/bin/sh
set -eu
export PATH="/app/bin${PATH:+:$PATH}"
export RUSTY_TEAMS_DISABLE_UPDATES=1
export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
export FLATPORT_HOST_DBUS_SESSION_BUS_ADDRESS="${DBUS_SESSION_BUS_ADDRESS:-}"
mkdir -p "$TMPDIR"

# Keep secret-portal-bridge alive across Rusty Teams self-relaunches
# (e.g. cold-start email realm switch, work/personal account switch, or sign-out).
exec /app/bin/secret-portal-bridge-exec /bin/sh -c '
  teams_pids() {
    for p in /proc/[0-9]*/exe; do
      [ -e "$p" ] || continue
      if [ "$(readlink "$p" 2>/dev/null || true)" = "/app/lib/rusty-teams/teams" ]; then
        pid="${p#/proc/}"
        printf "%s\n" "${pid%/exe}"
      fi
    done
  }

  on_term() {
    for pid in $(teams_pids); do
      kill -TERM "$pid" 2>/dev/null || true
    done
    exit 0
  }
  trap on_term TERM INT

  /app/lib/rusty-teams/teams "$@" &
  first_pid=$!
  rc=0
  wait "$first_pid" || rc=$?

  while [ -n "$(teams_pids)" ]; do
    sleep 1
  done
  exit "$rc"
' teams "$@"
