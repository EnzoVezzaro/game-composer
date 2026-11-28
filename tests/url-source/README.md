# URL-source verification (item 159 / H5)

Scope: **URL-based emulator and game source handling only.** This area does not
claim playability, does not invoke Kiri, and does not start a session.

Ownership: this directory is the only area authored in this worktree. In
particular, the `gc-snes-hy4-e2e` worktree and its files are not touched, and
`examples/snes` is read but never written.

## What is verified

`test_url_source.py` loads `examples/snes/gamecomposer.yml` through the real
manifest loader and checks both declared URL sources (EmulatorJS loader and
Kit’s Rooftop Run ROM):

1. both sources survive load/normalization as HTTPS URL sources with `sha256`
   and `maxBytes`, and no local `path`;
2. normalization is idempotent;
3. each URL downloads successfully and the bytes hash to the exact declared
   SHA-256, landing in a content-addressed cache keyed by that digest;
4. a cached asset is reused with zero network calls;
5. a wrong declared digest is rejected with a SHA-256 mismatch error;
6. `maxBytes` is enforced during streaming download;
7. downloaded assets are mounted read-only at `/gamecomposer/emulator/...` and
   `/gamecomposer/game/...`;
8. plain HTTP, embedded credentials, and a missing `sha256` are rejected;
9. the manifest file's SHA-256 is identical before and after the run.

All downloads and caches go to a per-run `TemporaryDirectory` **outside** the
repository. No file under `examples/` is created or modified.

## Run

```sh
cd tests/url-source
./run.sh
```

`run.sh` creates an ignored `.venv/` on first use with PyYAML and jsonschema,
then runs the harness. The harness exits 0 only when every check passes.
Requires network access to `cdn.emulatorjs.org` and `raw.githubusercontent.com`.

`EVIDENCE.md` records the exact commands and observed responses from the run
committed with this area.
