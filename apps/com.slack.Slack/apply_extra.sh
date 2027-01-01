#!/bin/bash
set -euo pipefail

cd /app/extra
[ -f slack.deb ] || { echo "missing extra-data: slack.deb" >&2; exit 1; }

rm -rf stage slack
mkdir -p stage

if [ -x /app/electron/electron ]; then
  # aarch64: extract only Slack's resources/ and run on native arm64 Electron
  bsdtar -xOf slack.deb 'data.tar*' | bsdtar --no-same-owner -xf - -C stage ./usr/lib/slack/resources
  [ -d stage/usr/lib/slack/resources ] || { echo "missing usr/lib/slack/resources in slack.deb" >&2; exit 1; }
  mv stage/usr/lib/slack slack

  UNPACKED="slack/resources/app.asar.unpacked/node_modules"
  if [ -d "$UNPACKED" ]; then
    install_stub() {
      local src="$1"
      local dst="$UNPACKED/$2"
      if [ -e "$dst" ]; then
        cp -f "/app/lib/slack-stubs/$src" "$dst"
      fi
    }
    install_stub slackdesktoputils.node "@tinyspeck/slack-desktop-utils/lib/binding/napi-v8/slackdesktoputils.node"
    install_stub file_handler_info.node "file-handler-info/build/Release/file_handler_info.node"
    install_stub electron_native_auth.node "electron-native-auth/build/Release/electron_native_auth.node"
    install_stub keymapping.node "@tinyspeck/native-keymap/build/Release/keymapping.node"
    install_stub empty.node "cf-prefs/build/Release/cf-prefs.node"
    install_stub empty.node "registry-js/build/Release/registry.node"
    install_stub empty.node "windows-focus-assist/build/Release/focusassist.node"
    install_stub empty.node "macos-notification-state/build/Release/notificationstate.node"
  fi
else
  # x86_64: extract full upstream Electron package
  bsdtar -xOf slack.deb 'data.tar*' | bsdtar --no-same-owner -xf - -C stage
  [ -d stage/usr/lib/slack ] || { echo "missing usr/lib/slack in slack.deb" >&2; exit 1; }
  mv stage/usr/lib/slack slack
fi

# Disable upstream self-updater and clean up temporary archive files.
rm -rf stage slack.deb slack/resources/app-update.yml
chmod -R u+w,a+rX,a-s slack

if command -v patch-electron-desktop-filename >/dev/null 2>&1 && [ -f slack/resources/app.asar ]; then
  patch-electron-desktop-filename --desktop-filename com.slack.Slack --skip-integrity-check slack/resources/app.asar || true
fi

if [ -x /app/electron/electron ]; then
  [ -f slack/resources/app.asar ] || { echo "slack app.asar missing after unpack" >&2; exit 1; }
else
  [ -x slack/slack ] || { echo "slack binary missing after unpack" >&2; exit 1; }
fi
