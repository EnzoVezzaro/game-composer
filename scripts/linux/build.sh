#!/usr/bin/env bash
# Build Kitty AppImage + .deb for one Linux architecture from this checkout.
# Usage: scripts/linux/build.sh x64|arm64   (set GC_DOCKER_CONTEXT to override)
set -euo pipefail

ARCH="${1:?usage: build.sh x64|arm64}"
case "$ARCH" in
  x64)   PLATFORM=linux/amd64 ;;
  arm64) PLATFORM=linux/arm64 ;;
  *) echo "unknown arch: $ARCH" >&2; exit 2 ;;
esac

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
CONTEXT="${GC_DOCKER_CONTEXT:-kiri}"
OUT="$ROOT/.linux-build/out"
mkdir -p "$OUT"

docker --context "$CONTEXT" build --platform "$PLATFORM" \
  -t "gc-linux-builder-$ARCH" -f "$ROOT/scripts/linux/Dockerfile" "$ROOT/scripts/linux"

docker --context "$CONTEXT" run --rm --platform "$PLATFORM" \
  -e "REPO_REV=$(git -C "$ROOT" rev-parse --short HEAD)" \
  -v "$ROOT:/src:ro" -v "$OUT:/out" \
  "gc-linux-builder-$ARCH" bash /build/build-inner.sh "$ARCH"
