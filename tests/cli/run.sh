#!/usr/bin/env bash
# Real-CLI lifecycle evidence for the local-source NES example.
#
# Runs the actual gamecomposer CLI module against tests/cli/gamecomposer.local.yml
# (local `path` sources, no HTTPS downloads), records command output, Kiri
# container state, and HTTP responses with UTC timestamps, then removes the
# container. This is lifecycle/transport evidence ONLY: it does not exercise
# input or render frames and must not be quoted as a playability claim.

set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
cd "$ROOT" || exit 1

MANIFEST="$HERE/gamecomposer.local.yml"
EVIDENCE="$HERE/evidence"
RUN_ID="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$EVIDENCE"

PY="${GC_CLI_PYTHON:-}"
if [ -z "$PY" ] && [ -x "$HERE/.venv/bin/python" ]; then
  PY="$HERE/.venv/bin/python"
fi
PY="${PY:-python3}"

PROJECT_ID="$(MANIFEST="$MANIFEST" "$PY" - <<'PY'
import hashlib, os, pathlib
p = pathlib.Path(os.environ["MANIFEST"]).resolve()
print(hashlib.sha256(str(p).encode("utf-8")).hexdigest()[:12])
PY
)"
CONTAINER="gc-${PROJECT_ID}-nes"
CLI=("$PY" -m gamecomposer.cli)

capture() {
  local name="$1"; shift
  local file="$EVIDENCE/${name}.${RUN_ID}.txt"
  {
    printf '# BEGIN %s\n' "$name"
    printf '# UTC %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
    printf '# CMD %s\n' "$*"
  } > "$file"
  "$@" >> "$file" 2>&1
  local rc=$?
  {
    printf '# EXIT %d\n' "$rc"
    printf '# UTC %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
    printf '# END %s\n' "$name"
  } >> "$file"
  printf 'captured %s (exit %d)\n' "$name" "$rc"
  return "$rc"
}

capture_http() {
  local label="$1" url="$2" compare="${3:-}"
  local file="$EVIDENCE/http-${label}.${RUN_ID}.txt"
  local body="$EVIDENCE/.http-body-${label}.${RUN_ID}"
  {
    printf '# BEGIN http:%s\n' "$label"
    printf '# UTC %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
    printf '# URL %s\n' "$url"
  } > "$file"

  # Kiri can publish the mapped port a fraction of a second before the guest
  # HTTP server accepts connections. Retry a short, bounded number of times.
  local rc=1
  for attempt in 1 2 3 4 5; do
    rm -f "$body"
    curl -sS --max-time 10 -D - "$url" -o "$body" > "$EVIDENCE/.http-headers-${label}.${RUN_ID}" 2>&1
    rc=$?
    printf '# TRY %d UTC %s EXIT %d\n' "$attempt" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$rc" >> "$file"
    if [ "$rc" -eq 0 ]; then
      break
    fi
    sleep 1
  done
  cat "$EVIDENCE/.http-headers-${label}.${RUN_ID}" >> "$file"
  rm -f "$EVIDENCE/.http-headers-${label}.${RUN_ID}"

  {
    printf '# HTTP_EXIT %d\n' "$rc"
    if [ -f "$body" ]; then
      printf '# BODY_BYTES %s\n' "$(wc -c < "$body" | tr -d ' ')"
      printf '# BODY_SHA256 %s\n' "$(shasum -a 256 "$body" | awk '{print $1}')"
    else
      printf '# BODY_BYTES 0\n# BODY_SHA256 MISSING\n'
    fi
    if [ -n "$compare" ]; then
      printf '# LOCAL_SHA256 %s\n' "$(shasum -a 256 "$compare" | awk '{print $1}')"
    fi
    printf '# UTC %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
    printf '# END http:%s\n' "$label"
  } >> "$file"
  rm -f "$body"
  printf 'captured http:%s (exit %d)\n' "$label" "$rc"
  return "$rc"
}

cleanup() {
  if command -v kiri >/dev/null 2>&1 && kiri inspect "$CONTAINER" >/dev/null 2>&1; then
    "${CLI[@]}" --file "$MANIFEST" --no-open down >> "$EVIDENCE/cleanup.${RUN_ID}.txt" 2>&1 || true
    printf 'cleanup: removed %s\n' "$CONTAINER"
  fi
}
trap cleanup EXIT

echo "run_id=$RUN_ID project_id=$PROJECT_ID container=$CONTAINER"
capture environment sh -c "uname -a; \"$PY\" --version; kiri --version 2>&1 | head -3"
capture config "${CLI[@]}" --file "$MANIFEST" --no-open config
capture up "${CLI[@]}" --file "$MANIFEST" --no-open up

UP_FILE="$EVIDENCE/up.${RUN_ID}.txt"
URL="$(grep -o 'http://127\.0\.0\.1:[0-9]\+/' "$UP_FILE" | head -1)"
echo "player_url=$URL"

capture kiri-ps kiri ps
capture kiri-inspect kiri inspect --format json "$CONTAINER"

if [ -n "$URL" ]; then
  capture_http root "${URL}" "$HERE/image/player.html"
  capture_http jsnes "${URL}jsnes.js" "$HERE/image/jsnes.min.js"
  capture_http rom "${URL}rom" "$HERE/green.nes"
  capture_http license "${URL}license" "$HERE/image/JSNES-LICENSE"
  capture kiri-logs kiri logs "$CONTAINER"
else
  echo "WARNING: no player URL in up output; HTTP evidence skipped" >&2
fi

capture status "${CLI[@]}" --file "$MANIFEST" --no-open status
capture down "${CLI[@]}" --file "$MANIFEST" --no-open down
capture kiri-ps-after kiri ps --filter "name=${CONTAINER}"

SUMMARY="$EVIDENCE/SUMMARY.${RUN_ID}.md"
{
  printf '# Real CLI lifecycle evidence — local-source NES\n\n'
  printf -- '- run_id (UTC): `%s`\n' "$RUN_ID"
  printf -- '- manifest: `tests/cli/gamecomposer.local.yml`\n'
  printf -- '- project_id: `%s`, container: `%s`\n' "$PROJECT_ID" "$CONTAINER"
  printf -- '- player URL from `up`: `%s`\n\n' "$URL"
  printf '## Captured files\n\n'
  for f in "$EVIDENCE"/*."${RUN_ID}".txt; do
    printf -- '- `%s`\n' "$(basename "$f")"
  done
  printf '\n## Boundary\n\n'
  printf 'This run proves CLI command execution, Kiri container state, and HTTP delivery of the\n'
  printf 'player/emulator/ROM/license routes from local `path` sources. It does **not** verify\n'
  printf 'input handling, rendered frames, or game play. No playability claim is made here.\n'
} > "$SUMMARY"
echo "summary=$SUMMARY"
