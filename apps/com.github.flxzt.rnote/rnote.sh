#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

export RUST_LOG="${RUST_LOG:-rnote=warn,rnote-cli=warn,rnote-engine=warn,rnote-compose=warn}"

exec /app/libexec/rnote "$@"
