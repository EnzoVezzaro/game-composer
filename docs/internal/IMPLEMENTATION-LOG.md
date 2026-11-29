# Implementation log — IMPL-1 … IMPL-12

**Snapshot:** 2026-11-28T12:55:37Z. **Run:** `run_4e444c3e6065` (workspace prefix `2324bd21-3291-4a6e-8952-3cd2d499ab9e::`).

**Method:** `orca orchestration task-list --run … --full --json` and `worker-list --json` for roster/dispatch/ownership, plus read-only `git -C <worktree> log / status / show` for commit evidence. No source file was edited outside this worktree; no Kiri command, restart, container action, push, or merge was performed.

**Result legend:** `PASS` = worker reported success with a commit and green scoped checks; `FAIL` = worker reported failure or failing checks; `INCONCLUSIVE` = not settled at the snapshot (no `worker_done` yet), including commits that exist but have no final report. “HEAD” is the worktree tip when a worker had not committed yet; the dirty-file note is read-only `git status --porcelain` at the snapshot.

| # | Worker (task / dispatch) | Exact worktree | File ownership | Commit SHA | Result |
|---|---|---|---|---|---|
| 1 | IMPL-1 URL deadline — `task_33fa05ee9a57` / `ctx_2c31f7fbe62d` | `/Users/mac/orca/workspaces/game-composer/gc-hy4-platform` | `gamecomposer/runtime.py` `_source_path` (139–200); new `tests/cli-impl/url-deadline/` | none — HEAD `8677f03`, clean | INCONCLUSIVE — dispatched, no report/commit |
| 2 | IMPL-2 readiness gate — `task_10e0ae290722` / `ctx_3f1e6349fba1` | `/Users/mac/orca/workspaces/game-composer/gc-hy4-playerux` | `gamecomposer/runtime.py` `_wait_for_player`; new `tests/cli-impl/ready/` | none — HEAD `1e2d61b`, clean | INCONCLUSIVE — dispatched, no report/commit |
| 3 | IMPL-3 manifest validation — `task_df011cfb728e` / `ctx_45d783b56ae8` | `/Users/mac/orca/workspaces/game-composer/gc-hy4-schema` | `gamecomposer/core.py`; new `tests/cli-impl/manifest/` | none — HEAD `73c31c0`, clean | INCONCLUSIVE — dispatched, no report/commit |
| 4 | IMPL-4 CLI error reporting — `task_7f1032c7ea12` / `ctx_44bfac438d94` | `/Users/mac/orca/workspaces/game-composer/gc-hy4-review` | `gamecomposer/cli.py`; new `tests/cli-impl/cli/` | none — HEAD `10c1d2c`, untracked `gamecomposer/` | INCONCLUSIVE — dispatched, work in progress |
| 5 | IMPL-5 cache integrity — `task_1f080be2d514` / `ctx_0b4848d02f6d` | `/Users/mac/orca/workspaces/game-composer/gc2-hy4-docs` | `gamecomposer/runtime.py` `_sha256`/cache helpers (130–170); new `tests/cli-impl/cache/` | none — HEAD `826856c`; modified `runtime.py`, untracked `tests/cli-impl/` | INCONCLUSIVE — dispatched, work in progress |
| 6 | IMPL-6 build timeout — `task_b2d5a0b4a579` / `ctx_49e48aa302a1` | `/Users/mac/orca/workspaces/game-composer/gc2-hy4-spec` | `gamecomposer/runtime.py` `_build_if_needed`; new `tests/cli-impl/build/` | none — HEAD `7bac623`, clean | INCONCLUSIVE — dispatched, no report/commit |
| 7 | IMPL-7 inspect hardening — `task_07e1eb46e318` / `ctx_5b1fe073c83d` | `/Users/mac/orca/workspaces/game-composer/gc3-hy4-cli` | `gamecomposer/runtime.py` `_inspect`; new `tests/cli-impl/inspect/` | none — HEAD `321e188`; modified `runtime.py`, untracked `tests/cli-impl/`, `tests/cli/`, `examples/nes/.gamecomposer/` | INCONCLUSIVE — dispatched, work in progress |
| 8 | IMPL-8 SDK URL contract — `task_92ce84e4950b` / `ctx_9876bb39c2f4` | `/Users/mac/orca/workspaces/game-composer/gc2-codex-cli` | `sdk/src/config.ts`, `sdk/test/` (existing) | `222158c` (“Validate SDK URL source configuration”; config.ts + test) | INCONCLUSIVE — commit present, no final report/tests claimed |
| 9 | IMPL-9 SDK lifecycle contract — `task_d327cd1421cf` / `ctx_a18eaedd5d21` | `/Users/mac/orca/workspaces/game-composer/gc2-codex-review` | `sdk/src/lifecycle.ts`, `sdk/test/` | none — HEAD `b294149`; modified `lifecycle.ts`, `sdk.test.mjs` | INCONCLUSIVE — dispatched, work in progress |
| 10 | IMPL-10 desktop bridge — `task_33e497bb6eea` / `ctx_bd206f1f6dba` | `/Users/mac/orca/workspaces/game-composer/gc-codex-desktop` | `desktop/src/python-api-bridge.cjs`, `desktop/test/` | none — HEAD `8d28dfb`; untracked `python-api-bridge.cjs` | INCONCLUSIVE — dispatched, work in progress |
| 11 | IMPL-11 NES player surface — `task_04b7fa382bdb` / `ctx_7378b401125e` | `/Users/mac/orca/workspaces/game-composer/gc3-codex-sdk` | `examples/nes/image/player.html`; new `tests/player-impl/`; no `serve.py` | none — HEAD `0bc1b44`; owned `player.html` currently deleted in worktree (mid-edit) | INCONCLUSIVE — dispatched, work in progress |
| 12 | IMPL-12 SNES player surface — `task_d5a0fc86cd32` / `ctx_f5b8cc01fa1e` | `/Users/mac/orca/workspaces/game-composer/gc-codex-e2e` | `examples/snes/image/player.html`; new `tests/snes-impl/`; no `serve.py` | none — HEAD `b6729e7`, clean | INCONCLUSIVE — dispatched, no report/commit |

## Adjacent workers (not counted in the 12)

These four workers plus this docs worker (`task_333cb3f2b4f8` / `ctx_4dd51e565bb2`, `gc-hy4-docs`) belong to the same item-161 wave but are not IMPL-1…12.

| Worker (task / dispatch) | Exact worktree | Result / evidence |
|---|---|---|
| E2E-161-A `task_1a991db24be3` / `ctx_6825e1596713` | `/Users/mac/orca/workspaces/game-composer/gc2-hy4-url` | PASS (analysis) — `4f5e6de`; manifest difference is URL+sha256+maxBytes → local path, but the 03:51Z success predates the daemon create wedge, so not the cause |
| E2E-161-B `task_3320cbb843f1` / `ctx_00b3adf90893` | `/Users/mac/orca/workspaces/game-composer/gc2-codex-python` | PASS (checklist) — `c7fb7e8`; four E2E conditions with required evidence paths |
| GC-161 CODE A `task_7cf209e29025` / `ctx_2d5f2a2728c6` | `/Users/mac/orca/workspaces/game-composer/gc2-hy4-url` | PASS (code fix, 3 mock tests) — `337ed29`; bounded `kiri run --detach` to 120 s, switched `_inspect` to `container inspect`; external `POST /containers/create` wedge remains open |
| GC-161 CODE B `task_fff8ba32d25f` / `ctx_06dd175418cd` | `/Users/mac/orca/workspaces/game-composer/gc2-codex-python` | INCONCLUSIVE — no commit; root cause (per-socket `urlopen(timeout=30)` slow trickle in `runtime._source_path`) is outside this worker's ownership |

## Bottom line

At the snapshot, no IMPL-1…12 worker had filed a final report; one (`222158c`) had committed and five others had visible uncommitted work. Every row is therefore INCONCLUSIVE at this snapshot, and this log is meant to be updated as those reports arrive — a commit alone is not a PASS, and none of these mock/static checks is a Kiri product-path or playability PASS. The external `POST /containers/create` execution gate identified by CODE A remains open; no Kiri command, restart, container action, push, or merge was performed by this docs worker.

## Item 159 — W1 runtime/player-port fix (2026-11-28)

- Wired each service's `outputs.port` into `GAMECOMPOSER_PORT`; all template and example image servers validate the value in `1..65535` and bind that port (default `8080`). Product `up` now uses strict player readiness. Failure messages identify the player-readiness stage and include the last transport error; newly started services identify the container-start stage in the service name.
- Tests: `/tmp/gc3-codex-cli-venv/bin/python -m pytest -q tests/configs/test_player_port_and_readiness.py tests/configs/test_runtime_local_sources_and_readiness.py tests/cli-impl/ready/test_wait_for_player.py` — **exit 0, 18 passed in 2.67s**. Full suite excluding the standalone URL-source script: **exit 1, 92 passed, 11 subtests passed, 1 failed in 33.10s**; remaining failure is pre-existing `tests/cli/evidence161/test_gc161_failure_point.py::test_up_success_path_passes_bounded_create_timeout`, whose fake Kiri does not provide HTTP readiness. Unfiltered `python -m pytest -q` cannot collect because `tests/url-source/test_url_source.py` calls `sys.exit(0)` at module import; that script's own checks reported 12/12 passed before pytest aborted collection.
- Real Kiri checks (UTC, isolated temporary template copies; each corresponding `gamecompose down` removed its created service):
  - `2026-11-28T15:23:20Z` `templates/07-snes-local-homebrew` `gamecompose up` exit **0**, printed `http://127.0.0.1:55468/`; `2026-11-28T15:23:22Z` curl exit **0**, HTTP **200**, player HTML confirmed; `gamecompose down` exit **0**.
  - `2026-11-28T15:23:22Z` `templates/03-nes-keyboard-first` `gamecompose up` exit **0**, printed `http://127.0.0.1:55484/`; `2026-11-28T15:23:25Z` curl exit **0**, HTTP **200**, player HTML confirmed; `gamecompose down` exit **0**.
