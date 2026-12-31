#!/bin/bash
set -euo pipefail

PREFIX="/app"
APP_ID="com.blackmagicdesign.FusionStudio"

echo "Building ${APP_ID}"

# Remove the separate headless Render Node installer first to free disk space
# before extracting the main Fusion Studio AppImage.
rm -f ./Blackmagic_Fusion_Render_Node_*_installer.run

chmod +x ./Blackmagic_Fusion_Studio_*_installer.run
./Blackmagic_Fusion_Studio_*_installer.run --appimage-extract > /dev/null 2>&1
rm -f ./Blackmagic_Fusion_Studio_*_installer.run

find squashfs-root -type f -exec chmod a+r,u+w {} +
find squashfs-root -type d -exec chmod a+rx,u+w {} +

# Install the .comp MIME type definition using the Flatpak app ID prefix so
# flatpak-builder exports it cleanly to the host desktop.
if [[ -f squashfs-root/fusion.xml ]]; then
  install -Dm644 squashfs-root/fusion.xml "${PREFIX}/share/mime/packages/${APP_ID}.xml"
fi

# Remove AppImage and installer artifacts not needed inside the Flatpak.
rm -rf \
  squashfs-root/AppRun \
  squashfs-root/.DirIcon \
  squashfs-root/FusionInstaller \
  squashfs-root/FusionInstaller.desktop \
  squashfs-root/Fusion.desktop \
  squashfs-root/Fusion.directory \
  squashfs-root/Fusion.menu \
  squashfs-root/filelist.txt \
  squashfs-root/fusion.xml \
  squashfs-root/blackmagic-*.png

# Keep the extracted Fusion Studio tree intact under /app/fusion so binary
# $ORIGIN:$ORIGIN/Frameworks/lib:$ORIGIN/Plugins RPATHs resolve cleanly.
mkdir -p "${PREFIX}/fusion"
shopt -s dotglob
mv squashfs-root/* "${PREFIX}/fusion/"
shopt -u dotglob
rmdir squashfs-root
