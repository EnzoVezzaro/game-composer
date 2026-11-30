# Kitty registry round 2 — item #228 report

- **Revision:** `979cc292cdf77277ea2e30aa76075ac364216cb7` (branch `EnzoVezzaro/kitty-registry-round2-item`, off game-composer `main` @ `979cc29`).
- **Scope (per coordinator):** game-composer checkout only. No read/write of the external `game-composer-registry` repo/worktrees; registry-repo `tools/validate.py` and `--registry-dir` registry pages are **out of scope**. No push, tag, merge, or external pin update. No `AGENTS.md` exists in this repo (checked).
- **Candidate list:** the eight round-1 blocked candidates in `docs/internal/REGISTRY-EXPANSION.md` §9.

## Method (real Kiri re-test, not static)

For each EmulatorJS candidate I reconstructed a **local** console in `.retest/<id>` (own `image/` from `examples/snes/image`, `EJS_core` set per candidate, generated **Kitty player shell v1** page, `emulator.source` = pinned `https://cdn.emulatorjs.org/4.2.3/data/loader.js` SHA-256 `69e0903b…287b2`), used the **open-licensed game + exact round-1 pinned ROM URL/SHA-256/size** recorded in `tests/registry-expansion/evidence/`, started a **real Kiri sandbox** with `kitty up`, and drove **real headless Chromium (Playwright 1.49, SwiftShader WebGL2)**: wait for EmulatorJS `.ejs_start_button`, click Kitty **Play**, `waitForFunction(window.EJS_emulator.started===true)`, read canvas `toDataURL`, inject input via `__GC_SNES_INPUT__`, re-read canvas. Sandboxes were `down`-ed. Pre-existing Kiri containers untouched.

**Caveat (honest boundary):** my reconstructions are *my own* consoles, not the actual proposed registry entries (those live in the out-of-scope registry repo). The round-1 in-repo evidence (`tests/registry-expansion/evidence/*.json`, `REPORT.md`) remains the authoritative record. My canvas frame-diff was not fully reliable in this headless setup; **no candidate produced a verified distinct after-frame + input-to-display change**, so **nothing is proven boot+play** and **nothing is added**.

## Methodology validation (control)

`ejs-snes-snes9x` (reconstructed, `EJS_core='snes9x'`, MIT *PoacherMon SNES* poachermon.sfc SHA `67a4109d…3a3c`): **started=true**, **input delivered** (`__GC_SNES_INPUT__` → `ok:true`, returns `true`), real Kiri up/down. Confirms harness reproduces a known-good baseline. Also re-verified template `01-nes-url-homebrew` (MIT *8-Bit Table Tennis*, `table_tennis_v1.0.nes` SHA `05122457…8ea3`, 40960→40976 bytes served): Kiri up, **player HTTP 200, `/jsnes.js` 200, `/rom` 200**, clean down. frame-diff on a known-good page was not conclusive headless, so `started`+input+HTTP+no-core-error is my evidence bar, not screenshot-only.

## Per-candidate round-2 results

| # | Candidate | Kind | Round-1 (in-repo evidence) | Round-2 re-test from this checkout | Verdict / exact reason | Added? |
|---|---|---|---|---|---|---|
| 1 | `ejs-snes-bsnes` | console | BLOCKED `console-ejs-snes-bsnes.json`: `page.waitForFunction: Timeout 90000ms`, `EJS_emulator.started` never true, also with upstream `pocket-bugs` | reconstructed `EJS_core='bsnes'`, MIT *PoacherMon SNES* (URL+SHA `67a4109d…`, size 262144); Kiri up OK; **started=false**, no canvas, no frame, no input; **no** page error, no canvas | **Blocked, not added**: bsnes core never starts in EmulatorJS 4.2.3 | no |
| 2 | `ejs-n64-mupen` | console | FAIL `console-ejs-n64-mupen.json`: core started, frame counter stayed 1, `PAGEERROR: table index is out of bounds`, identical frames | reconstructed `EJS_core='mupen64plus_next'`, MIT *Tortimer* `Tortimer.z64` (URL+SHA `fee3ad2e…`, size 229376); Kiri up OK; started=true + inputOk BUT **`PAGEERROR: table index is out of bounds`** + **frameAdvance=false** | **Blocked, not added**: reproduces round-1 fault; no input-to-display proof | no |
| 3 | `ejs-n64-parallel` | console | BLOCKED `console-ejs-n64-parallel.json`: `page.waitForFunction: Timeout 90000ms`, core never started | reconstructed `EJS_core='parallel-n64'`, MIT *Tortimer*; Kiri up OK; **started=false**, no canvas, no frame, no input | **Blocked, not added**: parallel-n64 core never starts | no |
| 4 | `ejs-gg-genesis` | console | BLOCKED `console-ejs-gg-genesis.json` / `session-01fix2.json`: core starts + frames advance, captured canvas **stays black**, no visible game/input response | reconstructed `EJS_core='segaGG'`, *Sega Tween.gg* GPL-3.0-or-later (URL+SHA `585b4e1e…`, size 32768; **also hit kitty "unsafe filename" until saved as safe `rom.gg`**); Kiri up OK; started=true + inputOk BUT **frameAdvance=false**, canvas **fully dark (darkPx=1.0)** | **Blocked, not added**: reproduces black-canvas / no input-to-display | no |
| 5 | `ejs-md-genesis` | console | FAIL `console-ejs-md-genesis.json` / `session-02fix2/03fix1`: core starts + frames advance, title screen never changes on input (14 gamepad + keyboard) | reconstructed `EJS_core='segaMD'`, MIT *MegaDrive Browser Homebrew Test* `test.bin` (URL+SHA `614f418c…`, size 2200); Kiri up OK; started=true + inputOk BUT **frameAdvance=false**, no visible change | **Blocked, not added**: no input-to-display proof | no |
| 6 | `ejs-pce-mednafen` | console | BLOCKED `console-ejs-pce-mednafen.json` / `session-03fix2.json`: `PAGEERROR: memory access out of bounds`, frame counter stuck at 1; "after fixing unsafe ROM filename core still did not render" | reconstructed `EJS_core='pce'`, *Bar Frog Tux.pce* GPL-3.0-or-later (URL+SHA `c358cf6d…`, size 622592; **also hit kitty "unsafe filename" until saved as safe `rom.pce`**); Kiri up OK; started=true + inputOk BUT **`PAGEERROR: memory access out of bounds`** + **frameAdvance=false** | **Blocked, not added**: reproduces round-1 fault | no |
| 7 | `a5200-pad` | controller | §9: **staged, no console yet**; no open-licensed Atari 5200 homebrew ROM w/ canonical URL; earlier PASS rows were on GB systems (`ejs-gb-gambatte__a5200-pad-*`) and "proved nothing", removed. `controller-a5200-pad.json` historical invalid | no `ejs-a5200` console exists in this checkout (or registry); no open-licensed A5200 game; cannot exercise | **Blocked, not added**: no proven console + no open-licensed game | no |
| 8 | `a7800-pad` | controller | §9: **staged, no console yet**; no open-licensed Atari 7800 homebrew ROM; earlier PASS on GB removed. `controller-a7800-pad.json` historical invalid | no `ejs-a7800` console; no open-licensed A7800 game; cannot exercise | **Blocked, not added**: no proven console + no open-licensed game | no |

## Player pages — current shell

`node templates/_shared/player-shell/build.cjs` regenerates **Kitty player shell v1** (`KITTY PLAYER SHELL v1`, shell.css `b6014602…`, shell.js `90dbe112…`). Local `pages` (16) + `tests/cli` regenerated: **no diff** (already current). `shell.css`/`shell.js` inlined byte-exact; strict-CSP single inline script. The **13 registry console pages** (`registryPages`: `consoles/ejs-*`, see `templates/_shared/player-shell/pages.json`) are written **only with `--registry-dir <checkout>`** and are **out of scope** here; my reconstructed consoles in `.retest` used my own generated shell-v1 page. No tracked player.html changed.

## Registry validator / CI run locally

- Python `gamecomposer.registry.validate_index` + `tests/registry`: **127 passed** (`tests/registry`), full suite **377 passed + 11 subtests**; run `PYTHONPATH=. .venv/bin/python -m pytest -q tests --ignore=tests/url-source/test_url_source.py --ignore=tests/url-swarm`. `tests/schema-swarm/validate.py` (v0.2 schema) available. CI (`.github/workflows/tests.yml`) python/sdk/desktop/cli-npm/python-package jobs not run end-to-end; **python core job reproduced** in fresh venv `pip install -e . pytest`.
- Live pinned registry read (network): `kitty registry ls --json` → state `online`, **80 entries** (this checkout: 16 consoles + 39 games + 15 controllers + 10 templates; +3 built-in N64 = 83 in app; doc `docs/REGISTRY.md` says 15/38/14/10 @ `ecdb90a4`/`2026.11.29`, reconcile separately). `REGISTRY_COMMIT=ecdb90a49a0a7e5115421c53731a61543dde1f9a`, `REGISTRY_INDEX_SHA256=75f02abd…a2c830`. **Not modified.**
- **Registry-repo `tools/validate.py` + `build_index.py`: out of scope** (external `game-composer-registry` repo not accessible; coordinator scope).
- `git diff --check`: clean.

## Nothing added / nothing changed

No registry entries added; no consoles/controllers added; no player.html edits; no pins/`REGISTRY_COMMIT`/`REGISTRY_INDEX_SHA256` changed; no existing changes lost. Scratch (`.retest`, `.pw`, smoke dirs) removed; disposable Kiri sandboxes `down`-ed; `.venv` is gitignored. **No push, tag, merge, publish.**

## What is verified vs what remains blocked

- **Verified:** Kiri real-session boot on `01-nes-url-homebrew` (MIT; player/emulator/ROM HTTP 200); known-good `ejs-snes-snes9x` control (started + input); shell rebuild no-op; full local CI green; live pinned registry reads. Round-1 in-repo evidence stands.
- **Blocked (exact):** 6 EmulatorJS console candidates reproduce round-1 failure modes (bsnes no-start; n64-mupen table-index + no frame change; n64-parallel no-start; GG black canvas + no input response; MD no input-to-display; PCE memory-out-of-bounds + no render) — **not proven boot+play, not added**; `a5200-pad`/`a7800-pad` blocked (no proven console + no open-licensed game); registry-repo validator/pages out of scope; `AGENTS.md` absent. My headless frame-diff not fully reliable → no screenshot-only PASS claimed.
