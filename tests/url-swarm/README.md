# Config A offline swarm verification (`tests/url-swarm/`)

Scope: **Config A — URL + SHA-256 source handling — verified read-only from
committed artifacts.** This area does not fetch anything from the network, does
not write anything outside this directory, and does not invoke Kiri. It makes
no playability claim.

Ownership: this directory is the only area authored in this worktree. No file
under `examples/`, `specs/`, `gamecomposer/`, `tests/url-source/`, or any other
worktree is created or modified.

## What is verified

`verify_config_a.py` reads pinned blobs from revision
`931906ad705de35801c004e9d7ec0f31d98f0e8d` with `git show` and runs 14 checks:

1. every cited artifact's committed blob digest matches the evidence ledger,
   and the working tree copy is byte-identical (read-only);
2. both committed Config A manifests (`examples/snes` and `examples/nes`)
   declare exactly `url` + `sha256` + `maxBytes` for emulator and game, with no
   local `path`;
3. the committed schema's `oneOf` forces a URL source to be HTTPS with a
   64-hex `sha256`, and both manifests validate against it;
4. the real `core._normalize_source` accepts all four declared sources
   idempotently and rejects plain HTTP, embedded credentials, and a missing
   `sha256`;
5. the real `runtime._source_path` verifies SHA-256, writes to a
   content-addressed cache, reuses the cache with zero downloads, rejects a
   wrong digest, and enforces `maxBytes`; the payload is replayed from the
   committed `examples/nes/green.nes` blob through a fake `urlopen`;
6. the real `runtime._source_mount` emits a read-only bind mount;
7. the committed SNES declarations match the digests recorded in the already
   committed H5 live-run `tests/url-source/EVIDENCE.md` — no refetch;
8. hard guards prove no real subprocess (therefore no Kiri) and no real
   network call occurred.

The fake downloads use bytes from a committed git blob and an `.invalid` URL.
Temporary files live in a `TemporaryDirectory` inside this directory and are
removed on exit. `PYTHONDONTWRITEBYTECODE=1` prevents `__pycache__` writes
elsewhere.

## Run

```sh
tests/url-swarm/run.sh; echo "EXIT=$?"
```

`run.sh` uses the pre-existing H5 venv interpreter when available (read-only,
no install); otherwise `python3`. It exits 0 only when all checks pass.
`EVIDENCE.md` records the exact commands and observed responses from the run
committed with this area.

## Boundary

This verifies Config A *declarations and the implementation's source-handling
code path* offline. It does not prove the remote URLs still serve those bytes
today, does not launch a container or emulator, and does not claim game
playability. Live fetch evidence belongs to `tests/url-source/EVIDENCE.md`.
