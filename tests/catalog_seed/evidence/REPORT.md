# Local catalog seed — per-item verification

Generated 2026-11-29T03:29:40+00:00 · catalog `/Users/mac/orca/workspaces/game-composer/gc-registry-10/tests/catalog_seed/.data/catalog.sqlite3`

PASS counts: consoles 10/10 · games 10/10 · controllers 10/10

| kind | id | name | provenance | status | evidence |
| --- | --- | --- | --- | --- | --- |
| console | `jsnes-nes` | JSNES (NES) | registry | PASS | `tests/catalog_seed/evidence/console-jsnes-nes.json` |
| console | `emulatorjs-snes` | EmulatorJS (SNES) | registry | PASS | `tests/catalog_seed/evidence/console-emulatorjs-snes.json` |
| console | `gopher64-n64` | gopher64 (N64, aarch64) | registry | PASS | `tests/catalog_seed/evidence/console-gopher64-n64.json` |
| console | `console-df1bdaa4` | NES — low power | config | PASS | `tests/catalog_seed/evidence/console-console-df1bdaa4.json` |
| console | `console-f843492d` | NES — high memory | config | PASS | `tests/catalog_seed/evidence/console-console-f843492d.json` |
| console | `console-049426ab` | NES — custom port | config | PASS | `tests/catalog_seed/evidence/console-console-049426ab.json` |
| console | `console-772be096` | SNES — low power | config | PASS | `tests/catalog_seed/evidence/console-console-772be096.json` |
| console | `console-330f76a0` | SNES — bridged | config | PASS | `tests/catalog_seed/evidence/console-console-330f76a0.json` |
| console | `console-72e63f35` | N64 — two cores | config | PASS | `tests/catalog_seed/evidence/console-console-72e63f35.json` |
| console | `console-b07eb071` | N64 — fast | config | PASS | `tests/catalog_seed/evidence/console-console-b07eb071.json` |
| game | `upload-2fea965a4346` | Composer Test Cart 01 | upload | PASS | `tests/catalog_seed/evidence/game-upload-2fea965a4346.json` |
| game | `upload-b4de8d275cb4` | Composer Test Cart 02 | upload | PASS | `tests/catalog_seed/evidence/game-upload-b4de8d275cb4.json` |
| game | `upload-f1bbea5d23dc` | Composer Test Cart 03 | upload | PASS | `tests/catalog_seed/evidence/game-upload-f1bbea5d23dc.json` |
| game | `upload-04159c746ca4` | Composer Test Cart 04 | upload | PASS | `tests/catalog_seed/evidence/game-upload-04159c746ca4.json` |
| game | `upload-a8b670430190` | Composer Test Cart 05 | upload | PASS | `tests/catalog_seed/evidence/game-upload-a8b670430190.json` |
| game | `upload-3a3498332649` | Composer Test Cart 06 | upload | PASS | `tests/catalog_seed/evidence/game-upload-3a3498332649.json` |
| game | `upload-371ac880d170` | Composer Test Cart 07 | upload | PASS | `tests/catalog_seed/evidence/game-upload-371ac880d170.json` |
| game | `upload-b3d6ec697504` | Composer Test Cart 08 | upload | PASS | `tests/catalog_seed/evidence/game-upload-b3d6ec697504.json` |
| game | `upload-967a21f46594` | Composer Test Cart 09 | upload | PASS | `tests/catalog_seed/evidence/game-upload-967a21f46594.json` |
| game | `upload-6d9cd069b114` | Composer Test Cart 10 | upload | PASS | `tests/catalog_seed/evidence/game-upload-6d9cd069b114.json` |
| controller | `nes-pad` | NES-style pad | registry | PASS | `tests/catalog_seed/evidence/controller-nes-pad.json` |
| controller | `snes-pad` | SNES-style pad | registry | PASS | `tests/catalog_seed/evidence/controller-snes-pad.json` |
| controller | `keyboard` | Keyboard only | registry | PASS | `tests/catalog_seed/evidence/controller-keyboard.json` |
| controller | `n64-pad` | N64-style pad | registry | PASS | `tests/catalog_seed/evidence/controller-n64-pad.json` |
| controller | `controller-c4cdbecd` | NES pad — keyboard | config | PASS | `tests/catalog_seed/evidence/controller-controller-c4cdbecd.json` |
| controller | `controller-3d34327e` | NES pad — two players | config | PASS | `tests/catalog_seed/evidence/controller-controller-3d34327e.json` |
| controller | `controller-2b9e71b0` | SNES pad — six button | config | PASS | `tests/catalog_seed/evidence/controller-controller-2b9e71b0.json` |
| controller | `controller-fa8aff55` | SNES pad — keyboard | config | PASS | `tests/catalog_seed/evidence/controller-controller-fa8aff55.json` |
| controller | `controller-04e84f42` | Keyboard — NES | config | PASS | `tests/catalog_seed/evidence/controller-controller-04e84f42.json` |
| controller | `controller-1e770bd2` | N64 pad — two players | config | PASS | `tests/catalog_seed/evidence/controller-controller-1e770bd2.json` |

Persistence (URL + upload saved in SQLite): **PASS** — `tests/catalog_seed/evidence/persistence-url-and-upload.json`

> Redaction note (2026-11-29, v0.2.0 pre-release): N64 rows in the JSON evidence originally named the old commercial N64 example game by id. That id was redacted; the N64 example is now `tortimer` (MIT homebrew). Re-running `tests/catalog_seed/verify.py` regenerates the evidence with `tortimer`.
