#!/bin/sh
set -eu

# In-sandbox flatpak-spawn shim for Rusty Teams.
# Upstream Rusty Teams expects Flatpak builds to invoke a host browser via
# `flatpak-spawn --host`. Because this Flatpak bundles an isolated Chromium
# inside the sandbox at /app/bin/chromium, strip flatpak-spawn transport flags
# and exec the command directly inside the sandbox, preserving inherited
# DevTools debugging pipe descriptors (FDs 3 and 4) with zero host access.

while [ $# -gt 0 ]; do
  case "$1" in
    --host|--watch-bus|--latest-version|--sandbox|--clear-env|--no-network)
      shift
      ;;
    --env=*)
      kv="${1#--env=}"
      case "$kv" in
        *=*)
          export "$kv"
          ;;
      esac
      shift
      ;;
    --env)
      shift
      if [ $# -gt 0 ]; then
        case "$1" in
          *=*)
            export "$1"
            ;;
        esac
        shift
      fi
      ;;
    --forward-fd=*|--directory=*|--sandbox-flag=*|--sandbox-expose=*|--sandbox-expose-ro=*)
      shift
      ;;
    --forward-fd|--directory|--sandbox-flag|--sandbox-expose|--sandbox-expose-ro)
      shift
      [ $# -gt 0 ] && shift
      ;;
    --)
      shift
      break
      ;;
    -*)
      shift
      ;;
    *)
      break
      ;;
  esac
done

[ $# -gt 0 ] || exit 127
exec "$@"
