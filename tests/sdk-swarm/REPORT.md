# SDK swarm C3: independent check of the TypeScript SDK results

- Date: 2026-11-28. Verifier: Claude Code (Opus 5.5), swarm C3. Not the author of `sdk/`.
- Target: `main` = `536879a08b8150d77bed6e16ddfe53f9960bbc41`. Its `sdk/` tree (`5df2c0a`) is identical to the one at merge `95f45c9`.
- Host: macOS (Darwin 25.6.0), node v22.23.4, npm 10.9.9.
- Scope: read-only. No `sdk/` source edits, no Kiri, no runtime launched. These are contract tests against a fake transport. They are not evidence that a game can be played.

## Command

```sh
tests/sdk-swarm/verify-sdk.sh main      # exit 0
```

The script runs `git archive <ref> sdk` into a temp dir and runs `npm ci`. It then runs the package's own `build`, `typecheck` and `node --test test/*.test.mjs` steps. Last, it applies seven source mutations to throwaway copies and checks that the suite fails for each one. The working tree is never touched.

## Output on main

```
ref=main sha=536879a08b8150d77bed6e16ddfe53f9960bbc41 node=v22.23.4 npm=10.9.9
--- baseline
build: PASS
typecheck: PASS
test: PASS
# tests 7
# pass 7
# fail 0
--- mutants (each must be caught)
unique-keys-off: CAUGHT (test)
no-freeze: CAUGHT (test)
null-root-accepted: CAUGHT (test)
no-source-prefix: CAUGHT (test)
down-sends-up: CAUGHT (test)
status-drops-options: CAUGHT (test)
apiVersion-type-drift: CAUGHT (typecheck)
--- result: PASS
```

I also ran `npm test` (build, then typecheck, then tests) by hand in a clean export of `main:sdk`. It printed `# tests 7 / # pass 7 / # fail 0`. Running each step on its own gave `build=0 typecheck=0 test=0`.

## Committed claims compared with what I observed

| Claim (file on main) | Observed | Verdict |
|---|---|---|
| `docs/internal/REPORT-INTEGRATION.md:66`: "Build, typecheck, and `7/7` tests passed" | build 0, typecheck 0, 7/7 pass on `536879a` | **CONFIRMED** |
| `docs/internal/E2E-CONSOLIDATED.md:47` (C11): the tests check parse errors, a frozen config, and a fake transport that records up/down/status, citing `c52804d` | True on `main` too. The mutants show the tests catch a broken duplicate-key check, a missing freeze, null-root handling, the source-name prefix on errors, the operation name, and option forwarding | **CONFIRMED** (contract-level only) |
| `docs/internal/OVERALL-REVIEW.md:17`: the parser accepts generic mappings and does not validate the v0.2 schema | `parseConfig` only parses YAML, requires a mapping root, rejects duplicate keys, and shallow-freezes the result. `GameComposerManifest` is a TypeScript type with no runtime validator | **CONFIRMED** |
| `docs/internal/REVIEW-NOTES.md:75`: "its three tests cover parsing and operation forwarding only" | True of the scaffold at `ac2e78d` (3 tests). `main` now has 7 | **STALE**: the count is out of date, but the description of the behavior still holds |
| `docs/internal/FINAL-EVIDENCE-MATRIX.md:44`: SDK source cited as `sdk/src/*` at `ac2e78d` | `sdk/src` changed after that commit (`config.ts` +51 lines, `index.ts` +10, adding the v0.2 types in `a2eaac6`) | **STALE**: the cited source is older than `main` |

## Test history (each ref run with the same script)

| Ref | Tests | typecheck | Mutants |
|---|---|---|---|
| `ac2e78d` (scaffold) | 3/3 pass | FAIL: no `typecheck` script at this ref yet, not a type error | not evaluated |
| `c52804d` (C11 citation) | 6/6 pass | FAIL: script missing, same reason | `status-drops-options` survived |
| `a2eaac6` (this branch's base) | 5/5 pass | PASS | `null-root-accepted` survived |
| `95f45c9` / `main` | 7/7 pass | PASS | all 7 caught |

## Remaining gaps (not regressions)

- The freeze is shallow. Nested objects stay mutable, and no test claims or checks deep immutability.
- The test named "parseConfig reads YAML using the v0.2 manifest structure" only checks parsed values. It does not validate the schema at runtime.
- Nothing here exercises a real transport, the Python CLI, or Kiri.
