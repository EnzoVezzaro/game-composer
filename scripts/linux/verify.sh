#!/usr/bin/env bash
# Launch the built packages in a real Linux container under Xvfb; write
# screenshots and logs to docs/evidence/linux-installer/.
# Usage: scripts/linux/verify.sh x64|arm64
set -euo pipefail

ARCH="${1:?usage: verify.sh x64|arm64}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
VERSION="$(node -p 'require(process.argv[1]).version' "$ROOT/desktop/package.json")"
case "$ARCH" in
  x64)   PLATFORM=linux/amd64; APPIMAGE="Kitty-${VERSION}-x86_64.AppImage"; DEB="kitty_${VERSION}_amd64.deb" ;;
  arm64) PLATFORM=linux/arm64; APPIMAGE="Kitty-${VERSION}-arm64.AppImage";  DEB="kitty_${VERSION}_arm64.deb" ;;
  *) echo "unknown arch: $ARCH" >&2; exit 2 ;;
esac

CONTEXT="${GC_DOCKER_CONTEXT:-kiri}"
OUT="$ROOT/.linux-build/out"
EVIDENCE="$ROOT/docs/evidence/linux-installer"
mkdir -p "$EVIDENCE"

docker --context "$CONTEXT" build --platform "$PLATFORM" \
  -t "gc-linux-verify-$ARCH" -f "$ROOT/scripts/linux/verify.Dockerfile" "$ROOT/scripts/linux"

docker --context "$CONTEXT" run --rm --platform "$PLATFORM" \
  -v "$OUT:/pkg:ro" -v "$EVIDENCE:/evidence" \
  "gc-linux-verify-$ARCH" bash /verify/verify-inner.sh "$ARCH" "$APPIMAGE" "$DEB"
