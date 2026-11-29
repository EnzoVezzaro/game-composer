#!/usr/bin/env bash
# Can a Kiri container be reached from the LAN? Starts ONE disposable alpine
# container serving a static test page (no game, no ROM, no Kitty manifest) on
# 0.0.0.0:<port>, curls it on loopback and on the LAN address, then removes it.
# The trap removes it even on Ctrl-C or error.
set -u
. "$(dirname "$0")/_lib.sh"
PORT="${PORT:-18555}"; NAME="kiri-probe-static-$$"
cleanup() { "$KIRI" rm -f "$NAME" >/dev/null 2>&1; echo "teardown: $("$KIRI" ps -a --filter name="$NAME" -q | wc -l | tr -d ' ') container(s) left"; }
trap cleanup EXIT INT TERM
LANIP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null)
"$KIRI" run -d --name "$NAME" -p "0.0.0.0:$PORT:8080" alpine:latest sh -c \
  'apk add -q busybox-extras >/dev/null 2>&1; mkdir -p /w; echo "<h1>kiri-probe static test page</h1>" > /w/index.html; exec httpd -f -p 8080 -h /w' >/dev/null
for _ in $(seq 1 20); do curl -s -o /dev/null --max-time 1 "http://127.0.0.1:$PORT/" && break; sleep 0.5; done
"$KIRI" ps --filter name="$NAME" --format 'published: {{.Ports}}'
for h in 127.0.0.1 ${LANIP:-}; do
  curl -s -o /dev/null --max-time 5 -w "$h -> %{http_code} in %{time_total}s\n" "http://$h:$PORT/" | redact
done
lsof -nP -iTCP:"$PORT" -sTCP:LISTEN 2>/dev/null | awk 'NR>1{print "listener:", $1, $9}'
