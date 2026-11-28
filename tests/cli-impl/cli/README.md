# IMPL-4 — CLI `up` error reporting (mock-based)

Scope: this directory and `gamecomposer/cli.py` only. No Kiri command, restart,
container action, push, or merge is performed by these tests.

The CLI now wraps `up` with a monotonic clock and, on failure, prints one
diagnosable line to stderr:

```
gamecompose: 'up' failed at stage 'build' after 180.0s: Kiri command timed out: build --tag
```

The stage is one of `build`, `run`, `inspect`, `player-ready` (or `unknown`).
It is determined from the runtime traceback — the raising function in
`gamecomposer.runtime` maps to a stage — with a message-pattern fallback for
exceptions that do not carry runtime frames. The exit code stays non-zero
(`2` for `ValueError`, `1` otherwise); non-`up` actions keep their original
plain error output.

## Run

From the repository root:

```sh
python3 -m pytest tests/cli-impl/cli/ -q
```

`gamecomposer.cli.execute` and the clock are mocked throughout; a real runtime
function is exercised only with `gamecomposer.runtime._run` patched, so nothing
touches Kiri or a container.
