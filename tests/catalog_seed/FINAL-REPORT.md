# Item 184 — local catalog seed: 10 consoles / 10 games / 10 controllers

Branch `ceo/registry-10`, base `930035e`. Local commits only; nothing pushed,
no public registry edits, no Kiri/tunnel changes, no credentials or spend.

## What was added (new files only)

- `gamecomposer/catalog_seed.py` — the seed descriptor set and an idempotent
  installer that writes through the real `Library` API (SQLite source of truth).
- `tests/catalog_seed/make_assets.py` + `assets/composer-test-cart-01..10.nes` —
  ten distinct, original, valid iNES mapper-0 homebrew carts (2×16 KiB PRG,
  8 KiB CHR, reset vectors at `$FFFC`). Every file has its own SHA-256; no
  third-party ROM bytes are copied.
- `tests/catalog_seed/verify.py` — builds one API evidence file per entry.
- `tests/catalog_seed/test_catalog_seed.py` — six pytest tests.
- `tests/catalog_seed/app-check.cjs` + `evidence/app/` — real Electron run.
- `tests/catalog_seed/install_live.py` — additive installer for the user data folder.

No item-189 file was modified (`catalog_db.py`, `local_catalog.py`, `api.py`,
`registry.py`, `sandboxes.py`, `library.py`, `shell.js`, `i18n/*`, `examples/n64`,
`tests/e2e-n64-real` are untouched).

## Where the entries live

- Live app catalog: `~/Library/Application Support/Game Composer/catalog.sqlite3`
  — after `install_live.py`: **10 consoles, 12 games, 10 controllers** (the
  user's two pre-existing games were preserved).
- Verification catalog: `tests/catalog_seed/.data/catalog.sqlite3` — exactly
  **10 / 10 / 10**.

## The 10 / 10 / 10 list (provenance)

| kind | id | name | provenance |
| --- | --- | --- | --- |
| console | `jsnes-nes` | JSNES (NES) | registry |
| console | `emulatorjs-snes` | EmulatorJS (SNES) | registry |
| console | `gopher64-n64` | gopher64 (N64, aarch64) | registry |
| console | `console-df1bdaa4` | NES — low power | config (base `jsnes-nes`) |
| console | `console-f843492d` | NES — high memory | config (base `jsnes-nes`) |
| console | `console-049426ab` | NES — custom port | config (base `jsnes-nes`) |
| console | `console-772be096` | SNES — low power | config (base `emulatorjs-snes`) |
| console | `console-330f76a0` | SNES — bridged | config (base `emulatorjs-snes`) |
| console | `console-72e63f35` | N64 — two cores | config (base `gopher64-n64`) |
| console | `console-b07eb071` | N64 — fast | config (base `gopher64-n64`) |
| game | `upload-2fea965a4346` | Composer Test Cart 01 | upload (`2fea965a…`, 40972 B) |
| game | `upload-b4de8d275cb4` | Composer Test Cart 02 | upload (`b4de8d27…`, 40972 B) |
| game | `upload-f1bbea5d23dc` | Composer Test Cart 03 | upload (`f1bbea5d…`, 40972 B) |
| game | `upload-04159c746ca4` | Composer Test Cart 04 | upload (`04159c74…`, 40972 B) |
| game | `upload-a8b670430190` | Composer Test Cart 05 | upload (`a8b67043…`, 40972 B) |
| game | `upload-3a3498332649` | Composer Test Cart 06 | upload (`3a349833…`, 40972 B) |
| game | `upload-371ac880d170` | Composer Test Cart 07 | upload (`371ac880…`, 40972 B) |
| game | `upload-b3d6ec697504` | Composer Test Cart 08 | upload (`b3d6ec69…`, 40972 B) |
| game | `upload-967a21f46594` | Composer Test Cart 09 | upload (`967a21f4…`, 40972 B) |
| game | `upload-6d9cd069b114` | Composer Test Cart 10 | upload (`6d9cd069…`, 40972 B) |
| controller | `nes-pad` | NES-style pad | registry |
| controller | `snes-pad` | SNES-style pad | registry |
| controller | `keyboard` | Keyboard only | registry |
| controller | `n64-pad` | N64-style pad | registry |
| controller | `controller-c4cdbecd` | NES pad — keyboard | config (base `nes-pad`) |
| controller | `controller-3d34327e` | NES pad — two players | config (base `nes-pad`) |
| controller | `controller-2b9e71b0` | SNES pad — six button | config (base `snes-pad`) |
| controller | `controller-fa8aff55` | SNES pad — keyboard | config (base `snes-pad`) |
| controller | `controller-04e84f42` | Keyboard — NES | config (base `keyboard`) |
| controller | `controller-1e770bd2` | N64 pad — two players | config (base `n64-pad`) |

Every entry has `id`, `name`, kind/platform (or `defaultMapping` for a registry
controller), `provenance`, `addedAt`; games additionally have pinned `sha256`,
`size`, `storedPath` and `fileName`. Console/controller configurations have a
`baseId` so `resolve_parts` resolves them to real registry items and composes
exactly like the base item.

> Honest note on provenance values: the file-backed games are `upload` (one of
> the requested url/upload/file values). Console and controller entries keep
> `registry`/`config`: a saved configuration is the only representation that
> `Library.resolve_parts` accepts, so a forced `file`/`url` provenance would
> make them uncomposable and would have to be reported as FAIL. The underlying
> registry item is recorded on every config via `baseId`.

## Per-item PASS/FAIL — 30 / 30 PASS

Each row is backed by a JSON file written from live `api.request(...)` calls:
`library.list`, `catalog.row` (SQLite), `sandbox.compose`, and — for games —
`sandbox.create` with manifest validation, ROM copy and SHA-256 comparison.
Full table: `tests/catalog_seed/evidence/REPORT.md`; machine-readable source:
`tests/catalog_seed/evidence/report.json`.

| kind | id | status | API evidence path |
| --- | --- | --- | --- |
| console | `jsnes-nes` | PASS | `tests/catalog_seed/evidence/console-jsnes-nes.json` |
| console | `emulatorjs-snes` | PASS | `tests/catalog_seed/evidence/console-emulatorjs-snes.json` |
| console | `gopher64-n64` | PASS | `tests/catalog_seed/evidence/console-gopher64-n64.json` |
| console | `console-df1bdaa4` | PASS | `tests/catalog_seed/evidence/console-console-df1bdaa4.json` |
| console | `console-f843492d` | PASS | `tests/catalog_seed/evidence/console-console-f843492d.json` |
| console | `console-049426ab` | PASS | `tests/catalog_seed/evidence/console-console-049426ab.json` |
| console | `console-772be096` | PASS | `tests/catalog_seed/evidence/console-console-772be096.json` |
| console | `console-330f76a0` | PASS | `tests/catalog_seed/evidence/console-console-330f76a0.json` |
| console | `console-72e63f35` | PASS | `tests/catalog_seed/evidence/console-console-72e63f35.json` |
| console | `console-b07eb071` | PASS | `tests/catalog_seed/evidence/console-console-b07eb071.json` |
| game | `upload-2fea965a4346` | PASS | `tests/catalog_seed/evidence/game-upload-2fea965a4346.json` |
| game | `upload-b4de8d275cb4` | PASS | `tests/catalog_seed/evidence/game-upload-b4de8d275cb4.json` |
| game | `upload-f1bbea5d23dc` | PASS | `tests/catalog_seed/evidence/game-upload-f1bbea5d23dc.json` |
| game | `upload-04159c746ca4` | PASS | `tests/catalog_seed/evidence/game-upload-04159c746ca4.json` |
| game | `upload-a8b670430190` | PASS | `tests/catalog_seed/evidence/game-upload-a8b670430190.json` |
| game | `upload-3a3498332649` | PASS | `tests/catalog_seed/evidence/game-upload-3a3498332649.json` |
| game | `upload-371ac880d170` | PASS | `tests/catalog_seed/evidence/game-upload-371ac880d170.json` |
| game | `upload-b3d6ec697504` | PASS | `tests/catalog_seed/evidence/game-upload-b3d6ec697504.json` |
| game | `upload-967a21f46594` | PASS | `tests/catalog_seed/evidence/game-upload-967a21f46594.json` |
| game | `upload-6d9cd069b114` | PASS | `tests/catalog_seed/evidence/game-upload-6d9cd069b114.json` |
| controller | `nes-pad` | PASS | `tests/catalog_seed/evidence/controller-nes-pad.json` |
| controller | `snes-pad` | PASS | `tests/catalog_seed/evidence/controller-snes-pad.json` |
| controller | `keyboard` | PASS | `tests/catalog_seed/evidence/controller-keyboard.json` |
| controller | `n64-pad` | PASS | `tests/catalog_seed/evidence/controller-n64-pad.json` |
| controller | `controller-c4cdbecd` | PASS | `tests/catalog_seed/evidence/controller-controller-c4cdbecd.json` |
| controller | `controller-3d34327e` | PASS | `tests/catalog_seed/evidence/controller-controller-3d34327e.json` |
| controller | `controller-2b9e71b0` | PASS | `tests/catalog_seed/evidence/controller-controller-2b9e71b0.json` |
| controller | `controller-fa8aff55` | PASS | `tests/catalog_seed/evidence/controller-controller-fa8aff55.json` |
| controller | `controller-04e84f42` | PASS | `tests/catalog_seed/evidence/controller-controller-04e84f42.json` |
| controller | `controller-1e770bd2` | PASS | `tests/catalog_seed/evidence/controller-controller-1e770bd2.json` |

Persistence of user-entered data (owner directive): **PASS** —
`tests/catalog_seed/evidence/persistence-url-and-upload.json` shows a URL
entry written by `library.addFromUrl` found again by `library.findByUrl` and a
file written by `library.addUpload` found again by `library.findBySha256`, both
with rows in the SQLite catalog.

## Electron app evidence (real screenshots)

The actual shell was launched against the seeded catalog; all three library
routes showed 10 cards each. Report: `tests/catalog_seed/evidence/app/report.json`.

| screenshot | SHA-256 |
| --- | --- |
| `tests/catalog_seed/evidence/app/library-consoles.png` | `6fb974df02330417f3b211d8ad666871fd9a0ef87aeb8c7159d66108376c0f8f` |
| `tests/catalog_seed/evidence/app/library-games.png` | `a1c13463c24e4eca10554a0105f47aeb5e013a49450f12b9ecc77cf2a4e96d29` |
| `tests/catalog_seed/evidence/app/library-controllers.png` | `d62d98b2cf097facc24d9b7f05c4f94cfa416034653819984334f34b62c16b1c` |

## QR phone controller (item 187) — still works

- Live app exposes `window.gameComposerDesktop.startPhoneController` as a
  function (`tests/catalog_seed/evidence/app/report.json`).
- The real `worlds-actions.js` module still offers the `phone` row action for a
  running sandbox with a URL: `{"primary":"open","secondary":["logs","restart","copy-url","phone"],"danger":["stop","down"]}`.
- `desktop/test/virtual-controller.test.cjs` passes in the Node suite.
- Item 187's decisive end-to-end evidence remains in
  `tests/virtual-controller/evidence/report.json` (`outcome: passed`, decoded
  QR, real emulator frame change).

## Tests

- `node --test desktop/test/*.test.cjs` (from `desktop/`): **295 tests, 290 pass,
  0 fail, 5 skipped**. Needed a local, gitignored `sdk/node_modules/yaml` copy
  from an existing sibling venv — no network install.
- `pytest` (Python 3.12 venv with `jsonschema`, `PYTHONPATH=<repo>`): **245 passed,
  11 subtests passed, 0 fail**, including the six new seed tests. One
  pre-existing script-style file, `tests/url-source/test_url_source.py`, calls
  `sys.exit` at import and is excluded with `--ignore` (not a pytest module).
- `npm run check`: clean, exit 0.

## Honest limits

Playability was proven at the API level (manifest validation, sandbox creation,
asset copy and SHA-256 verification) for every game, plus real Electron UI
evidence for availability. The ten synthetic carts were not played to a visible
frame in Kiri; item 189's real-N64 frame evidence
(`tests/e2e-n64-real/artifacts/`) remains the proof of a running emulator in
this environment. No entry was marked PASS on a static check alone.
