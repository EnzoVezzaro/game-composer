#!/usr/bin/env bash
# Runs inside scripts/linux/Dockerfile. Usage: build-inner.sh x64|arm64
set -euo pipefail

ARCH="$1"
case "$ARCH" in
  x64)   APPIMAGE_ARCH=x86_64; DEB_ARCH=amd64 ;;
  arm64) APPIMAGE_ARCH=arm64;  DEB_ARCH=arm64 ;;
  *) echo "unknown arch: $ARCH" >&2; exit 2 ;;
esac
# Passed by build.sh: a worktree .git file points at a host path that does not
# exist inside the container.
REPO_REV="${REPO_REV:-unknown}"

rm -rf /build/app /build/payload /build/out /build/sdk-src
mkdir -p /build/app /build/payload/sdk /build/payload/desktop-virtual-controller /build/out /out

# Electron app shell: source, bundled vendor assets, and a minimal manifest.
# Native dependencies are supplied by electron-builder, not by npm here.
cp -R /src/desktop/src /build/app/src
cp -R /src/desktop/assets /build/app/assets
# Main-process modules use relative requires from desktop/src into this folder.
# Keep it inside app.asar as well as the repository copy in extraResources.
cp -R /src/desktop/virtual-controller /build/app/virtual-controller
node -e '
  const p = require("/src/desktop/package.json");
  p.homepage = "https://github.com/EnzoVezzaro/game-composer";
  p.author = "Enzo Vezzaro";
  p.desktopName = "Kitty";
  delete p.dependencies; delete p.devDependencies; delete p.scripts;
  require("node:fs").writeFileSync("/build/app/package.json", JSON.stringify(p, null, 2));
'
VERSION="$(node -p 'require("/build/app/package.json").version')"

# SDK dist is built here from the same revision, not copied from the host.
cp -R /src/sdk /build/sdk-src
rm -rf /build/sdk-src/node_modules /build/sdk-src/dist
(cd /build/sdk-src && npm ci --no-audit --no-fund && npm run build)
cp -R /build/sdk-src/dist /build/payload/sdk/dist

# Shared Python core, templates, schema and controller service. The desktop
# shell resolves these at process.resourcesPath when packaged; see app.cjs.
cp -RL /src/gamecomposer /build/payload/gamecomposer
cp -R /src/templates /build/payload/templates
cp -R /src/specs /build/payload/specs
cp -R /src/desktop/virtual-controller/. /build/payload/desktop-virtual-controller/

(cd /build/app && npx --yes electron-builder@26.18.0 --linux "--$ARCH" -c /build/electron-builder.yml --publish never)

for f in /build/out/*.AppImage; do mv "$f" "/out/Kitty-${VERSION}-${APPIMAGE_ARCH}.AppImage"; done
for f in /build/out/*.deb; do mv "$f" "/out/kitty_${VERSION}_${DEB_ARCH}.deb"; done

{
  echo "revision=$REPO_REV arch=$ARCH built=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  file "/out/Kitty-${VERSION}-${APPIMAGE_ARCH}.AppImage" "/out/kitty_${VERSION}_${DEB_ARCH}.deb"
  stat -c '%n %s bytes' "/out/Kitty-${VERSION}-${APPIMAGE_ARCH}.AppImage" "/out/kitty_${VERSION}_${DEB_ARCH}.deb"
  sha256sum "/out/Kitty-${VERSION}-${APPIMAGE_ARCH}.AppImage" "/out/kitty_${VERSION}_${DEB_ARCH}.deb"
} | tee "/out/BUILD-INFO.$ARCH"
