#!/bin/sh
set -eu

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

# Disable automatic startup update checks on first launch; updates flow through Flatpak.
data_dir="${MOTTY_DATA_DIR:-${XDG_CONFIG_HOME:-$HOME/.config}/motty}"
config_db="$data_dir/config.db"
if [ ! -e "$config_db" ] && command -v python3 >/dev/null 2>&1; then
  mkdir -p "$data_dir"
  chmod 700 "$data_dir" 2>/dev/null || true
  python3 - "$config_db" <<'PY' || rm -f "$config_db"
import os, sqlite3, sys

db_path = sys.argv[1]
con = sqlite3.connect(db_path)
try:
    con.execute("PRAGMA journal_mode=DELETE")
    con.executescript(
        """
        CREATE TABLE records (
            kind    TEXT NOT NULL,
            id      TEXT NOT NULL,
            stamp   TEXT NOT NULL,
            deleted INTEGER NOT NULL DEFAULT 0,
            payload BLOB,
            PRIMARY KEY (kind, id)
        ) WITHOUT ROWID;
        CREATE TABLE local (
            key   TEXT PRIMARY KEY,
            value BLOB NOT NULL
        ) WITHOUT ROWID;
        CREATE TABLE meta (
            key   TEXT PRIMARY KEY,
            value TEXT NOT NULL
        ) WITHOUT ROWID;
        PRAGMA user_version = 1;
        """
    )
    con.execute("INSERT INTO meta (key, value) VALUES ('format', '32')")
    con.execute(
        "INSERT INTO local (key, value) VALUES ('state', ?)",
        (b'{"update_check":"off"}',),
    )
    con.commit()
finally:
    con.close()
os.chmod(db_path, 0o600)
PY
fi

exec /app/bin/secret-portal-bridge-exec /app/libexec/motty "$@"
