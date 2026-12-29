#!/bin/bash
set -euo pipefail

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

# Use the runtime's Wayland-capable SDL2 via SDL_DYNAMIC_API when running on Wayland
# so Mindustry's bundled Arc SDL2 opens a native Wayland surface without XWayland.
if [ -n "${WAYLAND_DISPLAY:-}" ]; then
  export SDL_VIDEODRIVER="${SDL_VIDEODRIVER:-wayland}"
  for sdl_so in \
    /usr/lib/x86_64-linux-gnu/libSDL2-2.0.so.0 \
    /usr/lib/aarch64-linux-gnu/libSDL2-2.0.so.0; do
    if [ -r "$sdl_so" ]; then
      export SDL_DYNAMIC_API="${SDL_DYNAMIC_API:-$sdl_so}"
      break
    fi
  done
fi

exec /app/jre/bin/java -Djava.io.tmpdir="$TMPDIR" -jar /app/bin/Mindustry.jar "$@"
