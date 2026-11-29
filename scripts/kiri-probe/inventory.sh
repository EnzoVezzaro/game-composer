#!/usr/bin/env bash
# Read-only inventory of Kiri: version, every top-level command, and the state
# of share, usb, k8s and machine. Creates nothing, starts nothing, signs in to nothing.
set -u
. "$(dirname "$0")/_lib.sh"
[ -x "$KIRI" ] || { echo "kiri not found at $KIRI" >&2; exit 1; }

section "kiri version (engine)"; to 20 "$KIRI" version 2>&1 | grep -E 'Version|OS/Arch|Kiri' | redact
section "kiri --help";           to 10 "$KIRI" --help 2>&1 | redact
for cmd in "share status" "usb list" "k8s status" "machine list" "raw images" "network ls"; do
  section "kiri $cmd"
  # shellcheck disable=SC2086
  to 25 "$KIRI" $cmd 2>&1 | head -15 | redact
  echo "[exit ${PIPESTATUS[0]}]"
done
section "kiri info (resources)"; to 20 "$KIRI" info 2>&1 | grep -E 'CPUs|Total Memory|Kernel Version|Default Runtime' | redact
section "published container ports (bind address matters for LAN exposure)"
to 20 "$KIRI" ps --format '{{.Names}}\t{{.Ports}}' 2>&1 | redact
section "share subcommands found in the binary (not all are in --help)"
strings -n 8 "$(readlink "$KIRI" || echo "$KIRI")" 2>/dev/null | grep -E '^ +kiri share ' | sort -u
section "host gamepads (USB vs Bluetooth: kiri usb can only pass USB)"
system_profiler SPUSBDataType 2>/dev/null | grep -E '^ {8}[^ ].*:$' || echo "(no USB devices listed)"
system_profiler SPBluetoothDataType 2>/dev/null | awk '/:$/{name=$0} /Minor Type: Gamepad/{gsub(/^ +/,"",name); print "bluetooth gamepad: " name}'
