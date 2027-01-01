#!/bin/bash
set -euo pipefail

export READER_DISABLE_UPDATES=1

exec /app/libexec/darkline-desktop "$@"
