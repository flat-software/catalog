#!/bin/bash
set -euo pipefail

cd /app/extra
[ -f discord.tar.br ] || { echo "missing extra-data: discord.tar.br" >&2; exit 1; }

decompress_br() {
  if command -v brotli >/dev/null 2>&1; then
    brotli -cd "$1"
  else
    /app/bin/brotli-cat "$1"
  fi
}

rm -rf discord
mkdir -p discord/modules

decompress_br discord.tar.br | tar --no-same-owner -xf - -C discord --strip-components=1

for module in *_module.tar.br; do
  [ -f "$module" ] || continue
  target_dir="discord/modules/${module%_module.tar.br}"
  mkdir -p "$target_dir"
  decompress_br "$module" | tar --no-same-owner -xf - -C "$target_dir" --strip-components=1
done

# Ensure Krisp noise suppression log directory exists inside the read-only /app/extra tree.
mkdir -p discord/modules/discord_krisp/KMS/logs

# Disable Discord's self-updater and point Discord to the packaged local modules directory.
python3 - <<'EOF'
import json
from pathlib import Path

info_path = Path("discord/resources/build_info.json")
if info_path.is_file():
    data = json.loads(info_path.read_text(encoding="utf-8"))
    data["newUpdater"] = False
    data["localModulesRoot"] = "/app/extra/discord/modules"
    info_path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
EOF

# MediaPipe opens *.tflite models read-write; stash originals and symlink to writable $XDG_DATA_HOME (/var/data).
voice_dir="discord/modules/discord_voice"
model_store="discord/mediapipe_models"
mkdir -p "$model_store"
for model in "$voice_dir"/*.tflite; do
  [ -f "$model" ] || continue
  name="${model##*/}"
  mv -f "$model" "$model_store/$name"
  ln -sfn "/var/data/mediapipe_models/$name" "$voice_dir/$name"
done

# Remove electron-updater config (if present) and temporary extra-data payloads.
rm -f discord/resources/app-update.yml discord.tar.br ./*_module.tar.br
chmod -R u+w,a+rX,a-s discord

if command -v patch-electron-desktop-filename >/dev/null 2>&1 && [ -f discord/resources/app.asar ]; then
  patch-electron-desktop-filename discord/resources/app.asar || true
fi
