# Registry expansion — audit, additions and evidence

Branch `EnzoVezzaro/gc-registry-expand`, base `8db94f4` (item 189 SQLite catalog +
URL/N64 wizard, item 184 catalog seed). Local commits only; no push, PR, merge,
public-registry edit, credentials, tunnel change or spend. Work is confined to
this worktree; the main checkout was not touched.

The audit below was compiled before any catalog entry was added. Phase 3 is
filled in with real, one-by-one sessions after the additions.

## 1. What exists today

| Surface | Reality |
| --- | --- |
| Public registry `EnzoVezzaro/game-composer-registry` at pinned commit `fddd40bd…` | 2 real consoles (`jsnes-nes`, `emulatorjs-snes`), 2 games (`8bit-table-tennis`, `pocket-bugs`), 3 controllers (`nes-pad`, `snes-pad`, `keyboard`); 10 templates. N64 trio is merged locally by `gamecomposer/local_catalog.py` at read time. |
| Item 184 local catalog seed | 10/10/10, but 7 of the 10 consoles and 6 of the 10 controllers are saved configurations of the same three/four registry items, and all 10 games are synthetic `Composer Test Cart` ROMs (`tests/catalog_seed/FINAL-REPORT.md`). Not real platform coverage. |
| Source of truth | `catalog.sqlite3` via `CatalogDB`; `library.json` is a mirror. `Library.resolve_parts` turns saved configs back into registry ids. |
| Runtime | `preview.compose` builds a v0.2 manifest from a console's `manifest` fragment + a game + a controller. `sandboxes.create*` writes it with verified assets, then `gamecompose up` builds/runs it on Kiri. Linux is the target guest; macOS is only the dev host. |

### What a console entry needs to actually run

1. `manifest.environment`: Linux guest, `build: ./image`, command/args/workingDir/env.
2. `manifest.emulator`: pinned HTTPS `source` (SHA-256, size cap), executable and argv; `{game}` is replaced with the mounted ROM.
3. `manifest.outputs`: `video: browser-local` plus a `port`; the guest serves a player page on that port.
4. `buildContext` + `files`: the image context (`Dockerfile`, `player.html`, `serve.py`) copied into the sandbox.
5. `supportedControls` and at least one controller with a `defaultMapping` for the console's `platform`.
6. A game whose `platform` equals the console's `platform`, with a fetchable, verified ROM.
7. A BIOS-free core — the architecture has no legal BIOS distribution path.

Existing consoles:

| Console | Emulator/core | Image | Player page | Port | Input | Game source |
| --- | --- | --- | --- | --- | --- | --- |
| `jsnes-nes` | JSNES 2.1.0 (`Apache-2.0`) | `python:3.12-alpine`, JSNES + license bundled | `consoles/jsnes-nes/image/player.html` (JSNES browser canvas, gamepad polling, save/load) | 8080 | NES pad / keyboard | MIT `table_tennis_v1.0.nes` (bundled) |
| `emulatorjs-snes` | EmulatorJS 4.2.3 / `snes9x` (`GPL-3.0`) | `python:3.12-alpine`, loader at runtime from pinned CDN | `consoles/emulatorjs-snes/image/player.html` (`EJS_core='snes9x'`, `window.__GC_SNES_INPUT__`) | 8084 | SNES pad | MIT `pocket-bugs.sfc` by pinned URL |
| `gopher64-n64` | gopher64 1.2.4 (`GPL-3.0`) | `ubuntu:24.04` + Xvfb/xdotool/ImageMagick | `examples/n64/image/player.html` (`/frame.jpg`, `/input`) | 8086 | N64 pad via X11 key events | user-supplied URL, SHA-pinned |

## 2. Console candidates (EmulatorJS / libretro browser player model)

Core names, BIOS requirements and licensing were read from
`https://emulatorjs.org/docs/systems/*` and `/docs4devs/cores` (EmulatorJS 4.2.3);
the loader at `https://cdn.emulatorjs.org/4.2.3/data/loader.js` is pinned by
SHA-256 in the existing registry. Core binaries are fetched by the browser at
run time and are not re-hosted, so the GPL/MPL license is honored without
redistributing emulator bytes.

| System | EJS core | Core license | BIOS | Runs in current architecture? | Disposition |
| --- | --- | --- | --- | --- | --- |
| NES/Famicom | `nes` → fceumm | GPL-2.0 | none (Disk System/Game Genie only) | yes, browser player | **added** `ejs-nes-fceumm` |
| NES/Famicom | `nestopia` | GPL-2.0 | none | yes | **added** `ejs-nes-nestopia` |
| SNES | `snes9x` | GPL-2.0 | none (BS-X optional) | yes | **added** `ejs-snes-snes9x` |
| SNES | `bsnes` | GPL-3.0 | none | yes | **added** `ejs-snes-bsnes` |
| Game Boy | `gb` → gambatte | GPL-2.0 | optional | yes | **added** `ejs-gb-gambatte` |
| Game Boy | `mgba` | MPL-2.0 | optional | yes | **added** `ejs-gb-mgba` |
| Game Boy Color | `gb` → gambatte (accepts `.gbc`) | GPL-2.0 | optional | yes | **added** `ejs-gbc-gambatte` |
| Game Boy Color | `mgba` | MPL-2.0 | optional | yes | **added** `ejs-gbc-mgba` |
| Game Boy Advance | `gba` → mGBA | MPL-2.0 | optional | yes | **added** `ejs-gba-mgba` |
| Nintendo 64 | `mupen64plus_next` | GPL-2.0 | none | yes (browser core; no native binary/VM needed) | **added** `ejs-n64-mupen` |
| Nintendo 64 | `parallel-n64` | GPL-2.0 | none | yes | **added** `ejs-n64-parallel` |
| Atari 2600 | `stella2014` | GPL-2.0 | none | yes | **added** `ejs-a2600-stella` |
| Sega Master System | `segaMS` → smsplus | GPL-2.0 | none required by smsplus | yes | blocked: no freely redistributable game with an explicit license was found in the audited sources; built MIT homebrew (`haroldo-ok/*`, `flavio-rmc/*`) ships source only. Adding an unbootable console would be padding. |
| Sega Game Gear | `segaGG` → genesis_plus_gx | GPL-2.0 | optional | yes | blocked: same licensed-game gap. |
| Mega Drive / Genesis | `segaMD` → genesis_plus_gx | GPL-2.0 | TMSS optional | yes | blocked: MIT source-only projects (`choice4genesis`, `lantern-of-veyra`) have no committed/prebuilt ROM. |
| Atari 5200 | `atari5200` → a5200 | GPL-2.0 | none | yes | blocked: no licensed game found. |
| Atari 7800 | `atari7800` → prosystem | GPL-2.0 | optional | yes | blocked: no licensed game found. |
| PC Engine / TurboGrafx-16 | `pce` → mednafen_pce | GPL-2.0 | none | yes | blocked: only MIT `TeoPCE.pce` catalog-manager program found; it requires an EverDrive catalog and is not a game. |
| Neo Geo Pocket | `ngp` → mednafen_ngp | GPL-2.0 | none | yes | blocked: no redistributable game found. |
| WonderSwan | `ws` → mednafen_wswan | GPL-2.0 | none | yes | blocked: no redistributable game found. |
| Virtual Boy | `vb` → beetle_vb | GPL-2.0 | none | yes | blocked: no redistributable game found. |
| Sega 32X | `sega32x` → picodrive | GPL-2.0 | none | yes (docs warn some picodrive cores are broken) | blocked: no licensed game found. |
| Atari Lynx | `handy` | GPL-2.0 | **required** proprietary `lynxboot.img` | no | skipped: no legal BIOS path. |
| ColecoVision | `gearcoleco` | GPL-2.0 | **required** proprietary `colecovision.rom` | no | skipped. |
| Nintendo DS | `melonds`/`desmume` | GPL-2.0 | **required** proprietary ARM BIOS + firmware | no | skipped. |
| PlayStation | `pcsx_rearmed`/`mednafen_psx_hw` | GPL-2.0 | **required** proprietary BIOS | no | skipped. |
| Sega CD / Saturn / 3DO / PSP / C64 etc. | picodrive / yabause / opera / ppsspp / vice | various | proprietary BIOS or system ROMs | no | skipped. |
| MSX | no core in EJS 4.2.3 | — | — | no | skipped: unsupported core. |

## 3. Game candidates

`/Users/mac/Desktop/Github/awesome-homebrew-games/data/collection.json` was the
first source: 70 entries, all hubs/scenes/tools/links; only 7 are named games,
none has a license field, a direct ROM URL, a size or a digest. It is useful as
a discovery index but cannot evidence redistribution rights, so no entry was
taken from it.

Licensed games were instead taken from three authoritative Homebrew Hub
databases, whose `game.json` carries an explicit `gameLicense` and developer:

| Source | Pinned commit | Entries scanned | With explicit game license |
| --- | --- | --- | --- |
| `nesdev-org/homebrew-db` | `7410c2d3e7cebbea4b4c68fd151c76c4aa46791c` | 25 | 8 |
| `gbdev/database` | `da546b35b9f732177a417701d527d3d9ce1df39d` | 1377 | 90 (filtered to MIT/GPL/Zlib/CC-BY/Unlicense) |
| `gbadev-org/games` | `fa2a53895c130c37d4a49533f8f28b559b0618a8` | 255 | 14 |

Plus well-known single-project homebrew from canonical release/raw URLs with
the author's MIT/GPL license in the source repository. Every selected game is
pinned by canonical HTTPS URL + SHA-256 + byte size; the license metadata (or
license text) is stored in `registry-staging/licenses/` next to the asset
descriptor. No commercial ROM, abandonware, BIOS or unclear-license file was
added. Game files larger than 5 MiB are pinned by URL+SHA only; in fact **all**
staged games are URL+SHA pins, so no third-party ROM bytes are committed.

## 4. Controller candidates

One real input profile per supported system (layout, button names, default
keyboard and gamepad mapping) plus generic Xbox/PlayStation/phone profiles.
The phone virtual pad uses the wire names from item 187
(`desktop/virtual-controller/input-map.cjs`: A/B/SELECT/START/UP/DOWN/LEFT/RIGHT)
and `gamepads: 0`. No saved-configuration variants were used as filler.

## 5. What was added

- `registry-staging/` — `catalog-spec.json`, `generate.py`, generated `index.json`
  (64 entries in the public one-`kind` format), image contexts, icons, layouts
  and 35 license files. Every file is pinned by path/size/SHA-256.
- `gamecomposer/staging_catalog.py` — additive merge of the staged index into
  the default catalog; local files get `localPath` so `Registry.file` reads them.
- `gamecomposer/local_catalog.py` — one additive call to the staging merge.
- `gamecomposer/catalog_seed.py` — `install_expansion()` installs all staged
  entries through the real `Library`/SQLite API; games go through
  `add_from_url` with SHA/size verification. Existing `install()` unchanged.
- `tests/registry-expansion/test_staging_catalog.py` — 10 tests, no network.

Counts after merge (real entries, excluding config variants): **15 consoles**
(3 existing + 12 new), **39 games** (3 existing + 36 new), **20 controllers**
(4 existing + 16 new).

## 6. Phase 3 — real sessions, one entry at a time

Evidence is produced by `tests/registry-expansion/e2e.py` (Python/API lifecycle)
and `tests/registry-expansion/capture.cjs` (Playwright). Each row uses a fresh
disposable sandbox, a real `gamecompose up` against Kiri, a real browser click
on Start Game, deterministic input through the page's input boundary, before/
after canvas captures with SHA-256, and `down` of only that disposable sandbox.
No existing sandbox (including `gc174-acceptance`) is stopped or removed.

The PASS/FAIL table is written to `tests/registry-expansion/evidence/REPORT.md`
after the runs. A row is PASS only when all of: container up, player HTTP 200,
EmulatorJS `started`, a canvas frame captured, input delivered to the core, and
a distinct after-frame. Static checks or API-only evidence never count as PASS.

## 7. Honest boundary

Adding an entry is not the same as publishing it: the public registry and its
pinned digest are untouched. Hosting ROM bytes or the emulator cores in that
repo would require a separate license review and the owner's approval.
