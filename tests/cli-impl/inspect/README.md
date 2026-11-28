# IMPL-7 — inspect hardening (mock-only)

Scope: `gamecomposer/runtime.py` `_inspect` + this directory only.

## What is preserved

The baddf2b behaviour stays: lifecycle state checks use the Docker-compatible
`kiri container inspect --format json <container>` form. The top-level
`kiri inspect` is never used because it hangs on missing names in Kiri 0.2.2.

## What is added

A bounded retry/backoff for transient daemon-busy errors in `_inspect`:

- A failure whose output looks like a transient busy state (`daemon/server/
  engine/backend ... busy`, `temporarily unavailable`, `try again later`,
  `too many connections`) is retried up to `_INSPECT_ATTEMPTS` (4) times with
  short exponential backoff from `_INSPECT_BACKOFF_SECONDS` (total < 0.4 s).
- A genuine not-found (`No such container`) still maps to `None` immediately,
  with no retry and no sleep.
- If the daemon is still busy after the final attempt, a clear `RuntimeError_`
  is raised naming the container, the attempt count and the daemon output. This
  avoids silently returning `None`, which would look like an absent container
  and could trigger a duplicate create.
- Malformed/empty inspect JSON still raises immediately, without retry.

## Constraints

Every test replaces `runtime._run` and `runtime.time.sleep` with in-memory
fakes. No Kiri CLI is invoked, no daemon is contacted or restarted, no container
is created/changed, no network call, no push and no merge.

## Run

```sh
python3 -m pytest -q tests/cli-impl/inspect/
```
