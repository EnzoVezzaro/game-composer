# GC-161 — code-side trace and bounded fix (evidence161)

Scope: `gamecomposer/runtime.py` + this directory only. Mock-only unit tests;
no Kiri CLI invocation, daemon restart, container action, network call, push,
or merge. Read-only inputs: committed `tests/cli/evidence/*.20261128T035131Z.txt`
(local-source success at 03:51Z), `tests/cli/evidence/VERDICT-buildkit0.*.md`,
`docs/internal/REPORT-INTEGRATION.md`, and `tests/url-source/E2E-161.md`.

## Trace of `gamecompose up`

`cli.main` -> `api.execute` -> `runtime.invoke(path, "up", names)` ->
`runtime._run_service` for each selected service. In `_run_service` the order is:

1. `_capability_check` (pure validation)
2. `_inspect(base, container)` — fresh-container check
3. `_build_if_needed` — `kiri image inspect` then (if absent) `kiri build`
4. `_source_mount` x2 — `_source_path` downloads+verifies URL sources into the
   content-addressed cache, or resolves local `path` sources
5. `_ensure_dirs` — creates `saves`/`writable`
6. assemble argv, then `kiri run --detach ...` -> Kiri daemon `POST /containers/create`
7. `_inspect` again, `_url` (published port) — the publish/URL step
8. (no `wait_for_player` exists in this worktree's runtime)

## Precise failure points (two, both now bounded)

**Primary code-level cause — step 4, URL acquisition in `_source_path`.**
`urlopen(request, timeout=30)` is a *per-socket* timeout, not an overall
deadline. A response that returns a small chunk just inside 30 s can keep the
`read()` loop alive past 180 s. This only affects the shipped URL+SHA-256
manifest (steps 4 for emulator and game), never the local-`path` manifest that
succeeded at 03:51Z. A hang here happens *before* `kiri run --detach`, so it
produces exactly the observed symptoms: no CLI output and no new container.

**Terminal external cause — step 6, `kiri run --detach` / `POST /containers/create`.**
When a daemon create wedges, this is the last call before the published-URL
lookup. The 03:51Z local-source create completed in one second; the later
bounded attempt produced no output and no container. The build diagnostic is a
separate, inconclusive path (180.007 s, no image, no root cause). Neither
publish (step 7) nor `wait_for_player` (absent in this worktree) can cause a
pre-create hang.

## Bounded fixes in our code

Three minimal changes, all on the `up` path, API unchanged:

1. `_source_path` now enforces a `_SOURCE_DOWNLOAD_DEADLINE = 30.0` s **total
   wall-clock** deadline via `time.monotonic()`, checked before and after each
   `read()`, with the socket timeout tied to the same constant. A slow trickle
   now fails closed with `URL asset download exceeded 30s total deadline`.
2. `_inspect` now uses the Docker-compatible `kiri container inspect` form
   instead of top-level `kiri inspect`, which hangs for missing names
   (observed as a 240 s `inspect --format` timeout in `docs/internal/REPORT-INTEGRATION.md`;
   main carries the same fix). A missing container now returns `None`
   promptly, so the pre-flight check cannot silently wedge.
3. The `kiri run --detach` call now has an explicit `_CREATE_TIMEOUT = 120` s
   bound (shorter than the ~180 s external budget). A wedged create now raises
   `Kiri command timed out: run --detach` with CLI output, instead of leaving
   the process silent until an external watchdog kills it.

None of these can make a wedged Kiri daemon create a container; they bound the
hangs and make the failure attributable. The external
`POST /containers/create` wedge remains the execution gate.

## Tests

`test_gc161_failure_point.py` (pytest, monkeypatch-only):

- `test_inspect_uses_container_inspect_and_maps_missing_to_absent`
- `test_up_failure_point_is_create_not_build_or_inspect`
- `test_up_success_path_passes_bounded_create_timeout`
- `test_slow_trickle_fires_total_deadline`
- `test_download_within_deadline_verifies_and_caches`

Run with:

```sh
PYTHONPATH=tests/url-source/.venv/lib/python3.14/site-packages \
  python3 -m pytest -q tests/cli/evidence161/
```
