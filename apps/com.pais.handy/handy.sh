#!/bin/bash
set -euo pipefail

# Keep downloaded Whisper/Parakeet models inside Flatpak's persistent data dir.
export HF_HOME="${XDG_DATA_HOME}/huggingface"
mkdir -p "$HF_HOME"

export LD_LIBRARY_PATH="/app/handy/usr/lib/Handy:/app/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"

exec /app/handy/usr/bin/handy "$@"
