#!/usr/bin/env bash
# Independent check of the committed TypeScript SDK results against sdk/ at a git ref.
# Exports sdk/ from REF into a temp dir (never touches the working tree), runs the
# package's own build/typecheck/test, then applies source mutations to the copy and
# confirms the suite catches each one.
# Usage: tests/sdk-swarm/verify-sdk.sh [ref]   (default: main)
set -uo pipefail

REF="${1:-main}"
REPO="$(git rev-parse --show-toplevel)"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/sdk-swarm.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT

SHA="$(git -C "$REPO" rev-parse "$REF")" || { echo "unknown ref: $REF"; exit 2; }
echo "ref=$REF sha=$SHA node=$(node --version) npm=$(npm --version)"
git -C "$REPO" archive "$SHA" sdk | tar -x -C "$WORK"
BASE="$WORK/sdk"
( cd "$BASE" && npm ci --no-audit --no-fund >/dev/null 2>&1 ) || { echo "npm ci failed"; exit 2; }

run_step() { ( cd "$1" && npm run --silent "$2" >"$1/.$2.log" 2>&1 ); }
run_tests() { ( cd "$1" && node --test test/*.test.mjs >"$1/.test.log" 2>&1 ); }

failures=0
echo "--- baseline"
for step in build typecheck; do
  if run_step "$BASE" "$step"; then echo "$step: PASS"; else echo "$step: FAIL"; failures=$((failures+1)); fi
done
if run_tests "$BASE"; then echo "test: PASS"; else echo "test: FAIL"; failures=$((failures+1)); fi
grep -E '^# (tests|pass|fail)' "$BASE/.test.log"

# name # file # sed expression # stage expected to fail (test or typecheck)
MUTANTS=(
  "unique-keys-off#src/config.ts#s/uniqueKeys: true/uniqueKeys: false/#test"
  "no-freeze#src/config.ts#s/return Object.freeze(value as Record<string, unknown>);/return value as Record<string, unknown>;/#test"
  "null-root-accepted#src/config.ts#s/value === null || //#test"
  "no-source-prefix#src/config.ts#s/super(\`\${sourceName}: \${message}\`/super(message/#test"
  "down-sends-up#src/lifecycle.ts#s/operation: \"down\"/operation: \"up\"/#test"
  "status-drops-options#src/lifecycle.ts#s/{ ...options, operation: \"status\" }/{ operation: \"status\" }/#test"
  "apiVersion-type-drift#src/config.ts#s/apiVersion: \"gamecomposer.dev\/v0.2\";/apiVersion: \"gamecomposer.dev\/v0.3\";/#typecheck"
)

echo "--- mutants (each must be caught)"
for spec in "${MUTANTS[@]}"; do
  IFS='#' read -r name file expr stage <<<"$spec"
  M="$WORK/m-$name"
  cp -R "$BASE" "$M"
  before="$(shasum "$M/$file")"
  sed -i.bak -e "$expr" "$M/$file" && rm -f "$M/$file.bak"
  if [ "$before" = "$(shasum "$M/$file")" ]; then
    echo "$name: NOT-APPLIED (pattern missing in $file)"; failures=$((failures+1)); continue
  fi
  if [ "$stage" = typecheck ]; then
    run_step "$M" typecheck; rc=$?
  else
    run_step "$M" build && run_tests "$M"; rc=$?
  fi
  if [ $rc -ne 0 ]; then echo "$name: CAUGHT ($stage)"; else echo "$name: SURVIVED"; failures=$((failures+1)); fi
done

echo "--- result: $([ $failures -eq 0 ] && echo PASS || echo "FAIL ($failures)")"
exit $([ $failures -eq 0 ] && echo 0 || echo 1)
