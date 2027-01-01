#!/bin/bash
set -euo pipefail

# Fast path for Rusty Teams's Chromium major-version probe (chrome_major).
if [[ $# -eq 1 && "$1" == "--version" ]]; then
  exec /app/helium/helium --version
fi

export TMPDIR="${TMPDIR:-$XDG_RUNTIME_DIR/app/$FLATPAK_ID}"
mkdir -p "$TMPDIR"

# Talk directly to the Flatpak session bus for zypak-wrapper (org.freedesktop.portal.Flatpak)
# and Chromium's DbusSecretPortal (org.freedesktop.portal.Secret).
if [[ -n "${FLATPORT_HOST_DBUS_SESSION_BUS_ADDRESS:-}" ]]; then
  export DBUS_SESSION_BUS_ADDRESS="$FLATPORT_HOST_DBUS_SESSION_BUS_ADDRESS"
fi

export CHROME_WRAPPER="/app/bin/chromium"
export CHROME_DESKTOP="io.github.danieldaeschle.RustyTeams.desktop"
export ZYPAK_LD_PRELOAD="${ZYPAK_LD_PRELOAD:-}"

is_headless=0
has_window_size=0
has_app_flag=0
for arg in "$@"; do
  case "$arg" in
    --headless|--headless=*) is_headless=1 ;;
    --window-size=*) has_window_size=1 ;;
    --app=*) has_app_flag=1 ;;
  esac
done

args=(
  --ozone-platform-hint=auto
  --enable-features=DbusSecretPortal,SecretPortalKeyProviderUseForEncryption
  --disable-component-update
)

if [[ $is_headless -eq 0 ]]; then
  args+=(--class=io.github.danieldaeschle.RustyTeams)
  if [[ $has_window_size -eq 0 ]]; then
    args+=(--window-size=1080,760)
  fi
fi

# In visible sign-in mode, rewrite the first positional URL into --app=<url> so
# sign-in opens in a clean single-window chromeless surface (no tab bar,
# address bar, bookmarks bar, or browser menus).
rewrote_url=0
for arg in "$@"; do
  if [[ $is_headless -eq 0 && $has_app_flag -eq 0 && $rewrote_url -eq 0 ]]; then
    case "$arg" in
      http://*|https://*)
        args+=("--app=$arg")
        rewrote_url=1
        continue
        ;;
    esac
  fi
  args+=("$arg")
done

exec zypak-wrapper /app/helium/helium "${args[@]}"
