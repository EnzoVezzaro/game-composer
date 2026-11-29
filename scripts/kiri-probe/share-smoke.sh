#!/usr/bin/env bash
# GATED live test of Kiri Share. It refuses to run unless BOTH:
#   1. `kiri share status` says you are signed in (this script never signs in), and
#   2. KIRI_PROBE_ALLOW_SHARE=1 is set (an explicit opt-in: it opens a PUBLIC link).
# Then it starts one disposable node:alpine container serving a static page and a
# WebSocket echo (no game, no ROM, no Kitty manifest), shares it, records URL
# format, HTTPS, headers the app sees, WebSocket support and latency, and tears
# the share and container down on exit, error or Ctrl-C.
set -u
. "$(dirname "$0")/_lib.sh"
HERE="$(cd "$(dirname "$0")" && pwd)"; NAME="kiri-probe-share-$$"; PORT="${PORT:-18556}"
status=$(to 20 "$KIRI" share status 2>&1)
if echo "$status" | grep -qi 'not signed in'; then
  echo "STOP: $status"; echo "This probe does not sign in. Run it after the owner runs 'kiri share login'."; exit 3
fi
[ "${KIRI_PROBE_ALLOW_SHARE:-}" = 1 ] || { echo "STOP: set KIRI_PROBE_ALLOW_SHARE=1 to open a public link."; exit 3; }

SHARE_PID=""; LOG="$(mktemp -t kiri-share)"
cleanup() {
  [ -n "$SHARE_PID" ] && kill "$SHARE_PID" 2>/dev/null; wait "$SHARE_PID" 2>/dev/null
  "$KIRI" rm -f "$NAME" >/dev/null 2>&1; rm -f "$LOG"
  section "teardown"; to 20 "$KIRI" share status 2>&1 | redact
  echo "containers left: $("$KIRI" ps -a --filter name="$NAME" -q | wc -l | tr -d ' ')"
}
trap cleanup EXIT INT TERM

"$KIRI" run -d --name "$NAME" -p "127.0.0.1:$PORT:8080" -v "$HERE/ws-echo-server.mjs:/srv/echo.mjs:ro" \
  node:22-alpine node /srv/echo.mjs >/dev/null || exit 1
for _ in $(seq 1 40); do curl -s -o /dev/null --max-time 1 "http://127.0.0.1:$PORT/" && break; sleep 0.5; done
section "local baseline"; node "$HERE/ws-rtt.mjs" "ws://127.0.0.1:$PORT/ws" 50

section "kiri share $NAME"
t0=$(perl -MTime::HiRes=time -e 'printf "%.3f", time')
"$KIRI" share "$NAME" >"$LOG" 2>&1 & SHARE_PID=$!
URL=""; for _ in $(seq 1 60); do URL=$(grep -oE 'https://[a-z0-9.-]+\.runkiri\.cloud' "$LOG" | head -1); [ -n "$URL" ] && break; sleep 0.5; done
t1=$(perl -MTime::HiRes=time -e 'printf "%.3f", time')
redact <"$LOG"
[ -n "$URL" ] || { echo "no URL within 30 s"; exit 1; }
echo "url format: $(echo "$URL" | sed -E 's#https://([a-z0-9-]+)\.#https://<name>.#')  (link ready in $(echo "$t1 - $t0" | bc)s)"

section "HTTPS + what the app sees"
curl -s -D - -o /dev/null --max-time 10 -w 'code=%{http_code} http=%{http_version} tls=%{time_appconnect}s ttfb=%{time_starttransfer}s\n' "$URL/" \
  | grep -iE '^(x-probe|server|strict|code=)'
curl -s -o /dev/null --max-time 10 -w 'plain http -> %{http_code} %{redirect_url}\n' "${URL/https:/http:}/"
section "HTTP latency x10"
for _ in $(seq 1 10); do curl -s -o /dev/null --max-time 10 -w '%{time_total}\n' "$URL/"; done | sort -n | awk '{a[NR]=$1} END{printf "min=%.3fs p50=%.3fs max=%.3fs\n", a[1], a[int((NR+1)/2)], a[NR]}'
section "WebSocket through the share"; node "$HERE/ws-rtt.mjs" "${URL/https:/wss:}/ws" 50
section "share status while live"; to 20 "$KIRI" share status 2>&1 | redact
