#!/usr/bin/env bash
# Run read-only URL-source verification and record exact commands + responses.
# Usage (from repository root):
#   URLSOURCE_PYTHON=/path/to/python tests/url-source/run-independent-report.sh [transcript-path]
set -uo pipefail

REPO_ROOT=$(cd "$(dirname "$0")/../.." && pwd)
cd "$REPO_ROOT" || exit 1
PYTHON=${URLSOURCE_PYTHON:-python3}
OUT=${1:-tests/url-source/evidence/independent-transcript.log}
WORK=$(mktemp -d "${TMPDIR:-/tmp}/gc-urlsource.XXXXXX")
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$(dirname "$OUT")"
: > "$OUT"
FAILED=0

run() {
  printf '$ %s\n' "$*" | tee -a "$OUT"
  "$@" 2>&1 | tee -a "$OUT"
  local code=${PIPESTATUS[0]}
  printf 'EXIT=%s\n\n' "$code" | tee -a "$OUT"
  if [ "$code" -ne 0 ]; then FAILED=1; fi
  return 0
}

printf 'repo=%s\n' "$REPO_ROOT" | tee -a "$OUT"
printf 'workdir=%s (removed on exit)\n\n' "$WORK" | tee -a "$OUT"

run "$PYTHON" --version
run git status --short -- examples/snes
run shasum -a 256 examples/snes/gamecomposer.yml
run env PYTHONDONTWRITEBYTECODE=1 PYTHONPATH="$REPO_ROOT" "$PYTHON" -m gamecomposer.cli --file examples/snes/gamecomposer.yml config
run env PYTHONDONTWRITEBYTECODE=1 PYTHONPATH="$REPO_ROOT" "$PYTHON" tests/url-source/verify_url_source.py --manifest examples/snes/gamecomposer.yml --cache-dir "$WORK/cache" --json-out "$WORK/results.json"
run git status --short -- examples/snes
run shasum -a 256 examples/snes/gamecomposer.yml
run git status --short

printf 'VERDICT=%s\n' "$([ "$FAILED" -eq 0 ] && echo PASS || echo FAIL)" | tee -a "$OUT"
exit "$FAILED"
