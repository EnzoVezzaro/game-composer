# Item 212 — registry wiring (hy4 handoff)

Worktree: `gc-registry-hy4`, branch `ceo/gc-registry-hy4`, based on local `main` = `a710b81`.
Committed locally only; nothing was pushed, merged, deployed or written outside this worktree.

## Verified registry pin (fetched read-only from GitHub)

- Tag `2026.11.29` is an annotated tag object `c5b17ab29e71a309ba056add74c165fec8e20088`
  pointing at commit **`ecdb90a49a0a7e5115421c53731a61543dde1f9a`**.
- `index.json` fetched from
  `https://raw.githubusercontent.com/EnzoVezzaro/game-composer-registry/ecdb90a49a0a7e5115421c53731a61543dde1f9a/index.json`
  is **158,321 bytes** with SHA-256
  **`75f02abd8e527f2c637a7f65f9105623c1cf71b4be41b9a446c9dcea62a2c830`**
  (matches the CEO's `75f02abd…` prefix).
- `version` = `2026.11.29`; entry counts: **10 templates / 15 consoles / 38 games / 14 controllers**
  (77 public entries; the client adds 6 local N64 entries for a merged catalog of 83).

Commands used to verify, with results:

```sh
curl -sS https://api.github.com/repos/EnzoVezzaro/game-composer-registry/git/ref/tags/2026.11.29
# -> tag object c5b17ab29e71a309ba056add74c165fec8e20088

curl -sS https://api.github.com/repos/EnzoVezzaro/game-composer-registry/git/tags/c5b17ab29e71a309ba056add74c165fec8e20088
# -> object.sha ecdb90a49a0a7e5115421c53731a61543dde1f9a (type commit)

curl -sS https://raw.githubusercontent.com/EnzoVezzaro/game-composer-registry/ecdb90a49a0a7e5115421c53731a61543dde1f9a/index.json -o index.json
wc -c index.json && shasum -a 256 index.json
# -> 158321
# -> 75f02abd8e527f2c637a7f65f9105623c1cf71b4be41b9a446c9dcea62a2c830
```

## Changes made in this repo

- `gamecomposer/registry.py` — `REGISTRY_COMMIT = "ecdb90a49a0a7e5115421c53731a61543dde1f9a"`
  (tag `2026.11.29`) and `REGISTRY_INDEX_SHA256 = "75f02abd8e527f2c637a7f65f9105623c1cf71b4be41b9a446c9dcea62a2c830"`.
  `DEFAULT_INDEX_URL` and the client's SHA check derive from these automatically.
- `docs/REGISTRY.md` — same commit/tag/SHA, stale `TODO(registry-sha)` removed, counts already matched
  (10/15/38/14); a note points to this report for the fresh live check and marks the `.log` files as
  historical evidence from the `v1.0.0` pin.
- `README.md`, `landing/index.html` — removed stale `TODO(registry-sha)` comments; the published counts
  (10 templates / 15 consoles / 38 games / 14 controllers) already matched the verified index.
- `gamecomposer/catalog_seed.py` — docstring now describes the new registry instead of the old 2/2/3 snapshot.
- `docs/REGISTRY-EXPANSION.md`, `HANDOFF-174.md` — added notes that their `fddd40bd…` values are the
  historical snapshot and that item 212 advanced the pin; no historical evidence was rewritten.

No hardcoded pin existed in the SDK or desktop to change: `sdk/src/registry.ts` exposes
`registryIndexUrl(commit, repo?)` which takes the commit as a parameter, and the desktop settings view
derives the displayed pinned version from the 40-hex commit in the detected index URL. Both remain
consistent with the new pin and were verified by their suites.

## Verification commands and results (all green)

Environment: Python 3.14.7 venv at `.venv` with `PyYAML 6.0.4`, `jsonschema 4.26.0`, `pytest 9.2.0`;
Node v22.23.4 / npm 10.9.9, dependencies installed with `npm ci` from the committed lockfiles.

```sh
python3 -m venv .venv
.venv/bin/pip install 'PyYAML>=6,<7' 'jsonschema>=4.18,<5' pytest
.venv/bin/pip install -e .

.venv/bin/python -m pytest -q --ignore=tests/url-source/test_url_source.py
# -> 293 passed, 11 subtests passed in 26.99s; exit 0

.venv/bin/python tests/url-source/test_url_source.py
# -> --- result: 12/12 checks passed ---; exit 0
#    (standalone script; calls sys.exit, so excluded from pytest collection)

.venv/bin/python -m pytest -q tests/registry
# -> 98 passed; exit 0

npm --prefix sdk ci && npm --prefix sdk test
# -> # tests 22 / # pass 22 / # fail 0; exit 0

npm --prefix desktop ci && npm --prefix desktop test
# -> # tests 406 / # pass 406 / # fail 0; exit 0
```

CLI checks against the live pinned index (warm cache in a temporary `GAMECOMPOSER_CACHE_DIR`):

```sh
GAMECOMPOSER_CACHE_DIR=<tmp> .venv/bin/kitty registry ls --json
# -> state=online, version=2026.11.29, count=83,
#    url=https://raw.githubusercontent.com/EnzoVezzaro/game-composer-registry/ecdb90a49a0a7e5115421c53731a61543dde1f9a/index.json

GAMECOMPOSER_CACHE_DIR=<tmp> .venv/bin/kitty registry ls --kind console --json
# -> count=16 (15 public consoles + built-in gopher64-n64)

GAMECOMPOSER_CACHE_DIR=<tmp> .venv/bin/kitty registry platforms
# -> platform table renders (a2600 1/3/4/0, gb 2/10/4/0, ...)
```

Offline fallback: with the cache warm, a fetcher raising `RegistryUnavailable` and `catalog(refresh=True)`
returned `state="offline"`, message `Offline, showing cached catalog`, version `2026.11.29`, 83 entries —
i.e. the cached index was reused as designed. No regressions were found; no fixes to the client were needed.

## Left

Nothing outstanding. The registry repo work was already done and pushed by the other worker; this repo is
pinned to it, all suites are green, and the change is committed locally with no push.
