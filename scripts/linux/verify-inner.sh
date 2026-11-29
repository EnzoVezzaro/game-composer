#!/usr/bin/env bash
# Runs inside scripts/linux/verify.Dockerfile.
# Usage: verify-inner.sh ARCH APPIMAGE_FILENAME DEB_FILENAME
set -uo pipefail

ARCH="$1"
APPIMAGE="$2"
DEB="$3"
mkdir -p /evidence

capture() {
  local name="$1" bin="$2"; shift 2
  : > "/evidence/${name}.log"
  Xvfb :99 -screen 0 1280x800x24 -nolisten tcp >"/evidence/${name}-xvfb.log" 2>&1 &
  local xvfb_pid=$!
  export DISPLAY=:99
  sleep 2
  "$bin" "$@" --no-sandbox --disable-dev-shm-usage --enable-logging=stderr >>"/evidence/${name}.log" 2>&1 &
  local app_pid=$!
  sleep "${LAUNCH_WAIT_SECONDS:-25}"
  if kill -0 "$app_pid" 2>/dev/null; then echo "ALIVE" >>"/evidence/${name}.log"; else echo "EXITED" >>"/evidence/${name}.log"; fi
  import -window root "/evidence/${name}.png" >>"/evidence/${name}.log" 2>&1 || echo "SCREENSHOT_FAILED" >>"/evidence/${name}.log"
  xwininfo -root -tree >"/evidence/${name}-windows.txt" 2>&1 || true
  if grep -qi kitty "/evidence/${name}-windows.txt"; then echo "WINDOW_KITTY_SEEN" >>"/evidence/${name}.log"; else echo "WINDOW_KITTY_MISSING" >>"/evidence/${name}.log"; fi
  kill "$app_pid" 2>/dev/null || true
  wait "$app_pid" 2>/dev/null || true
  kill "$xvfb_pid" 2>/dev/null || true
  wait "$xvfb_pid" 2>/dev/null || true
}

echo "=== AppImage: $APPIMAGE ===" | tee "/evidence/appimage-${ARCH}.txt"
if [ "$ARCH" = x64 ]; then
  # QEMU binfmt rejects the AppImage's patched ELF header (Exec format error),
  # and the VM has no /dev/fuse. Extract the embedded squashfs and launch the
  # identical Electron payload from it; the runtime itself is appimagetool 12.
  apt-get update -qq >>"/evidence/appimage-${ARCH}.txt" 2>&1
  apt-get install -y -qq squashfs-tools >>"/evidence/appimage-${ARCH}.txt" 2>&1
  OFFSET="$(grep -aob hsqs "/pkg/${APPIMAGE}" | tail -1 | cut -d: -f1)"
  dd if="/pkg/${APPIMAGE}" of=/tmp/kitty-appimage.sqfs bs=4M iflag=skip_bytes skip="$OFFSET" status=none
  unsquashfs -q -d /tmp/kitty-appimage /tmp/kitty-appimage.sqfs >>"/evidence/appimage-${ARCH}.txt" 2>&1
  echo "squashfs_offset=$OFFSET (payload launch, AppImage runtime not executed)" >>"/evidence/appimage-${ARCH}.txt"
  capture "appimage-${ARCH}" /tmp/kitty-appimage/game-composer-desktop-shell
else
  # libfuse2 is absent in the VM; extract-and-run exercises the same payload.
  capture "appimage-${ARCH}" "/pkg/${APPIMAGE}" --appimage-extract-and-run
fi

echo "=== .deb: $DEB ===" | tee "/evidence/deb-${ARCH}.txt"
apt-get update -qq >>"/evidence/deb-${ARCH}.txt" 2>&1
apt-get install -y "/pkg/${DEB}" >>"/evidence/deb-${ARCH}.txt" 2>&1
dpkg -L kitty | grep -E '/(bin|sbin)/' >>"/evidence/deb-${ARCH}.txt" 2>&1 || true
KITTY_BIN="$(dpkg -L kitty 2>/dev/null | grep -E '^/usr/bin/' | head -1)"
if [ -z "$KITTY_BIN" ]; then KITTY_BIN=/opt/Kitty/game-composer-desktop-shell; fi
if [ -n "$KITTY_BIN" ]; then
  capture "deb-${ARCH}" "$KITTY_BIN"
else
  echo "NO_DEB_BINARY" >>"/evidence/deb-${ARCH}.txt"
fi

echo "=== python ABI / packages ===" >"/evidence/python-${ARCH}.txt"
python3 -V >>"/evidence/python-${ARCH}.txt" 2>&1
python3 -c 'import yaml, jsonschema; print("yaml", yaml.__version__); print("jsonschema", jsonschema.__version__)' >>"/evidence/python-${ARCH}.txt" 2>&1

sha256sum /pkg/*.AppImage /pkg/*.deb >"/evidence/sha256-${ARCH}.txt" 2>&1
