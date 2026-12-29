#!/bin/bash
set -euxo pipefail

export HOME="/tmp/winebuild-home"
export WINEPREFIX="/app/share/prefix-template"
export WINEDLLOVERRIDES="mscoree,mshtml="
export WINEDEBUG="-all"

mkdir -p "$HOME" "$WINEPREFIX"

/app/wine/bin/wineboot --init
/app/wine/bin/wineserver -w

# Replace Wine's per-namespace winmd files with its combined LGPL Windows.winmd
rm -f "$WINEPREFIX/drive_c/windows/system32/winmetadata"/windows.*.winmd
mkdir -p "$WINEPREFIX/drive_c/windows/system32/winmetadata"
cp -f /app/wine/share/wine/winmd/Windows.winmd "$WINEPREFIX/drive_c/windows/system32/winmetadata/Windows.winmd"

# Import deterministic .NET 4.8 registry delta + Affinity base registry config
/app/wine/bin/wine regedit /S dotnet48-delta.reg
/app/wine/bin/wine regedit /S affinity-base.reg
/app/wine/bin/wineserver -w

# Pre-create the 32 .NET 4.8 symlinks in system32 & syswow64 -> /app/extra/dotnet48/... (ZERO MS bytes in OSTree!)
SYMLINK_COUNT=0
while IFS=$'\t' read -r kind rel _rest; do
    if [ "$kind" = "symlink" ] && [ -n "$rel" ]; then
        dst="$WINEPREFIX/drive_c/$rel"
        mkdir -p "$(dirname "$dst")"
        ln -sfn "/app/extra/dotnet48/$rel" "$dst"
        SYMLINK_COUNT=$((SYMLINK_COUNT + 1))
    fi
done < dotnet48-filemap.tsv
echo "Created $SYMLINK_COUNT dotnet48 template symlinks"
test "$SYMLINK_COUNT" -eq 32

# Clean up build-user profile and transient state; keep Public profile
find "$WINEPREFIX/drive_c/users" -mindepth 1 -maxdepth 1 ! -name Public -exec rm -rf {} +
rm -rf "$WINEPREFIX/drive_c/windows/temp"/* "$WINEPREFIX/dosdevices"
printf 'disable\n' > "$WINEPREFIX/.update-timestamp"
printf '3.3.4.5118-r1\n' > "$WINEPREFIX/.template-version"

# Sanity checks
test -f "$WINEPREFIX/system.reg"
test -f "$WINEPREFIX/user.reg"
test -f "$WINEPREFIX/userdef.reg"
test -L "$WINEPREFIX/drive_c/windows/system32/mscoree.dll"
grep -q "No Update Check" "$WINEPREFIX/system.reg"
grep -q "4.8.03761" "$WINEPREFIX/system.reg"
echo "Template prefix built cleanly:"
ls -lh "$WINEPREFIX"/*.reg
