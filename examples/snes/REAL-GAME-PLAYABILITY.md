# SNES real-game playability — Pocket Bugs / EmulatorJS 4.2.3

**Verdict: INCONCLUSIVE — exact failing gate: no recognisable in-game *after*-frame correlated with input.** In each of two fresh, headed-Chrome sessions a real `START GAME` click rendered a recognisable 14-colour scene, a real START keypress changed that frame, and the emulator core kept advancing frames (280→1001 and 301→1022), but every post-input canvas frame was the same 2-colour blank (`#000000` plus the page-background strip). The narrow "recognisable in-game frame CHANGE" bar is therefore **not met in either session**, so a PASS is not claimed. This is not a repeat of the old DPAD_RIGHT/BUTTON_1 report: the correct start button was identified from the pinned upstream source and verified empirically, and the blank was cross-checked with two independent canvas capture paths.

Run identity: 2026-11-28 07:46–07:50 UTC, evidence directory `examples/snes/evidence-real/run-20261128T0749Z/`, worktree `gc-snes-hy4-e2e` at `bc084daa2a3ee9fc4696167eeab78bd07151b3a8` (fast-forwarded from `beaddd5` to `origin/main` before the run). No container, daemon, restart, deploy, push, merge or production/8788 action was performed.

## What the pinned upstream project actually requires

Sources read at `https://github.com/eoinjordan/snes-studio/tree/6582d92d990ab91bed24064a431c757c576b16f4` (raw files at the same commit):

- `snesstudio/templates/main.c.j2`: `main()` calls `snesstudio_init()`, then **`snesstudio_show_start_menu()`**, then `load_scene(boot_scene)` where `boot_scene` is `scenes[1]` (`garden_hub`) when `scenes[0]` is `title`. `snesstudio_on_action()` fires actor `interact` chains on an `A` rising edge; `snesstudio_on_step()` fires scene trigger zones; `snesstudio_show_text()` blocks until `A`.
- `snesstudio/templates/snesstudio_snes.c.j2`: the start menu literally prints **`Press START or A`** and loops on `padsCurrent(0)` until `KEY_START` or `KEY_A`; D-pad movement is 1 px/frame; dialogue boxes wait for `KEY_A`.
- `examples/pocket-bugs/project.snesproj`: title scene has a full-screen `press_start` trigger to `start_adventure` → `garden_hub`; garden triggers are `to_patch` at `(112,0,32,16)` and `to_club` at `(240,96,16,48)`.
- `scripts/make_pocket_bugs.py`: confirms the scene graph, the garden hub and the scripted battle chains.
- `docs/EMULATOR.md`: the browser preview uses EmulatorJS; ROM building needs the local PVSnesLib toolchain and is a separate step.
- `snesstudio/sim.py` / `scripts/snes_studio_cli.py`: `snes-studio play` is a **terminal story simulator**, not a browser input driver; it was used only as documentation, never as a substitute for real browser input.

Therefore the intended sequence is: real click on the EmulatorJS `START GAME` affordance → **START or A** to leave the title/start menu → `A` to clear the garden intro dialogue → D-pad to walk and actor interactions. The old report's `DPAD_RIGHT` press preceded the start button and could not affect the blocking menu, which explains its byte-identical frame.

**Inference, not a finding:** `snesstudio_set_scene()` in the generated runtime re-runs `bgInitTileSet()` / `bgInitMapSet()` (VRAM DMA) from `load_scene()` without an explicit VBlank wait, whereas `snesstudio_init()` performs the same writes before `setScreenOn()`. That is a plausible source-level explanation for the black screen after the menu breaks; this run does not prove that causal claim.

## Pinned assets — fetched and hashed

Source of truth: `examples/snes/gamecomposer.yml`; full machine-readable result in `examples/snes/evidence-real/run-20261128T0749Z/http-verification.json`.

| Asset | Exact URL | Bytes | Expected SHA-256 | Observed | Result |
|---|---|---:|---|---|---|
| EmulatorJS 4.2.3 loader | `https://cdn.emulatorjs.org/4.2.3/data/loader.js` | 7594 | `69e0903bf1e2f62ced78895e7e511fa26e11316f7eb734925c35e919ba1287b2` | identical | match, within `maxBytes` |
| Pocket Bugs ROM | `https://raw.githubusercontent.com/eoinjordan/snes-studio/6582d92d990ab91bed24064a431c757c576b16f4/web/public/roms/pocket-bugs.sfc` | 262144 | `f1e3c67382b2de3a4dc25fffe0f026085977b0ab4169d9b5181b93674a69efad` | identical | match, within `maxBytes` |

## Host-local server (unmodified shipped files, port only)

An unmodified copy of `examples/snes/image/serve.py` and `examples/snes/image/player.html` was served on `127.0.0.1:5601`; the **only** change to `serve.py` was the listen literal `("0.0.0.0", 8080)` → `("127.0.0.1", 5601)`. The pinned loader was served at `/emulator.js` and the ROM at `/rom`.

| File | SHA-256 |
|---|---|
| `serve.py` source | `6b73221dd2e9b8a85c4f53d07d9f86580597f47c72696eaf525e52f2906b500b` |
| `serve.py` copy (port literal only) | `4f77a7e9b007fb4e253f73c27655b14a71d9fd94269bc31b5f5376512ea94a27` |
| `player.html` source and copy | `2d8c587295b5776804232606e5e1b802eba23af5f575a05bdd77ffbbdc22a556` |
| served loader | `69e0903bf1e2f62ced78895e7e511fa26e11316f7eb734925c35e919ba1287b2` |
| served ROM | `f1e3c67382b2de3a4dc25fffe0f026085977b0ab4169d9b5181b93674a69efad` |

HTTP probes: `GET /` 200 (1505 B), `GET /emulator.js` 200 (7594 B), `GET /rom` 200 (262144 B), `HEAD /rom` 200, `GET /missing` 404. See `server-digests.json` and `server.log` in the evidence directory.

## Browser sessions and raw input

Each session used a fresh `chromium.launch({channel:'chrome',headless:false})`, a fresh browser context, viewport 1280×900 at deviceScaleFactor 2, and a real Playwright click on the visible `START GAME` button. Chrome version 158.0.8127.38. After the click: `started=true`, `paused=false`, `failedToStart=false`, `ejsVersion=4.2.3`, `gameUrl=/rom`, `document.activeElement.id=game`.

Live key map from `defaultControllers[0]` (index → key → button): `0 x → BUTTON_2`, `1 s → BUTTON_4`, `2 v → SELECT`, `3 enter → START`, `4 up → DPAD_UP`, `5 down → DPAD_DOWN`, `6 left → DPAD_LEFT`, `7 right → DPAD_RIGHT`, `8 z → BUTTON_1 (A)`, `9 a → BUTTON_3`, `10 q → L`, `11 e → R`.

Per session: 16 core-boundary calls (high-level `gameManager.simulateInput` + `cwrap(simulate_input)` for each press and release), recorded verbatim in `session-{1,2}/input-boundary.txt` and `session-{1,2}/session.json`. Console errors / HTTP ≥400 / failed requests: **0 / 0 / 0** in both sessions. `toDataURL()` captures inside `requestAnimationFrame` agreed byte-for-byte in verdict with the Playwright canvas-element screenshots, so the blank is on the emulator framebuffer, not a cleared back-buffer capture artifact.

Sequence and timestamps (UTC):

| Session | START (`Enter`, 150 ms) | A (`z`, 150 ms) | DPAD_UP held 3 s | A interact (`z`) |
|---|---|---|---|---|
| 1 | 07:49:22.478 | 07:49:23.990 | 07:49:25→07:49:28 | 07:49:29.856 |
| 2 | 07:49:42.762 | 07:49:44.293 | 07:49:45→07:49:48 | 07:49:50.108 |

## Canvas frames (element screenshots, not viewport screenshots)

Distinct-colour count is **exact**, over every decoded pixel. The secondary bilinear-256×192 count is kept only to compare with the earlier report: its "4061 colours" came from bilinear interpolation inventing blended pixels; the frame actually contains 14 colours. Recognisable threshold used here: ≥8 exact colours; a 2-colour blank never passes.

| Frame | SHA-256 | Dimensions | Exact colours | Bilinear 256×192 | Frame counter | ISO timestamp |
|---|---|---:|---:|---:|---:|---|
| S1 `00-after-start-click` | `03f2007b91a48c0b7ae9a4b74efd253d7017e5455586d07adb9c9b99a9910d68` | 2176×1634 | 14 | 3074 | 280 | 2026-11-28T07:49:22.320Z |
| S1 `01-after-start` | `00de8237ee5be308614ddce89b099eeadbcb401e530b3b70add6286080395748` | 2176×1634 | 2 | 2 | 371 | 2026-11-28T07:49:23.836Z |
| S1 `02-after-a` | `00de8237ee5be308614ddce89b099eeadbcb401e530b3b70add6286080395748` | 2176×1634 | 2 | 2 | 463 | 2026-11-28T07:49:25.369Z |
| S1 `03a-up-held` | `00de8237ee5be308614ddce89b099eeadbcb401e530b3b70add6286080395748` | 2176×1634 | 2 | 2 | 564 | 2026-11-28T07:49:27.050Z |
| S1 `03-after-up` | `00de8237ee5be308614ddce89b099eeadbcb401e530b3b70add6286080395748` | 2176×1634 | 2 | 2 | 723 | 2026-11-28T07:49:29.700Z |
| S1 `04-after-a-interact` | `00de8237ee5be308614ddce89b099eeadbcb401e530b3b70add6286080395748` | 2176×1634 | 2 | 2 | 813 | 2026-11-28T07:49:31.197Z |
| S1 `05-final` | `00de8237ee5be308614ddce89b099eeadbcb401e530b3b70add6286080395748` | 2176×1634 | 2 | 2 | 1001 | 2026-11-28T07:49:34.330Z |
| S2 `00-after-start-click` | `03f2007b91a48c0b7ae9a4b74efd253d7017e5455586d07adb9c9b99a9910d68` | 2176×1634 | 14 | 3074 | 301 | 2026-11-28T07:49:42.604Z |
| S2 `01-after-start` | `00de8237ee5be308614ddce89b099eeadbcb401e530b3b70add6286080395748` | 2176×1634 | 2 | 2 | 393 | 2026-11-28T07:49:44.132Z |
| S2 `02-after-a` | `00de8237ee5be308614ddce89b099eeadbcb401e530b3b70add6286080395748` | 2176×1634 | 2 | 2 | 483 | 2026-11-28T07:49:45.630Z |
| S2 `03a-up-held` | `00de8237ee5be308614ddce89b099eeadbcb401e530b3b70add6286080395748` | 2176×1634 | 2 | 2 | 582 | 2026-11-28T07:49:47.283Z |
| S2 `03-after-up` | `00de8237ee5be308614ddce89b099eeadbcb401e530b3b70add6286080395748` | 2176×1634 | 2 | 2 | 742 | 2026-11-28T07:49:49.948Z |
| S2 `04-after-a-interact` | `00de8237ee5be308614ddce89b099eeadbcb401e530b3b70add6286080395748` | 2176×1634 | 2 | 2 | 832 | 2026-11-28T07:49:51.446Z |
| S2 `05-final` | `00de8237ee5be308614ddce89b099eeadbcb401e530b3b70add6286080395748` | 2176×1634 | 2 | 2 | 1022 | 2026-11-28T07:49:54.625Z |

The pre-input frame is a recognisable tiled garden/title scene (wooden fence, grass, flower beds, pale path and blue panel). The blank has two colours: `#000000` across the 2176×1632 drawable area and a `#10131a` two-row strip where the page background shows through the 1634 px element.

### Gate assessment

| Gate | Session 1 | Session 2 |
|---|---|---|
| Real `START GAME` click | pass | pass |
| Recognisable pre-input frame | pass (14 colours) | pass (14 colours) |
| Input reached `simulate_input` core boundary | pass (16 calls) | pass (16 calls) |
| Frame counter advanced | pass (280→1001) | pass (301→1022) |
| Post-input frame changed SHA vs pre-input | pass | pass |
| **Post-input frame recognisable and changed** | **FAIL — 2-colour blank** | **FAIL — 2-colour blank** |
| Console/HTTP/failed-request cleanliness | pass (0/0/0) | pass (0/0/0) |

**Exhaustive input check (diagnostic, not the two scored sessions):** from a fresh page per button, `x`, `s`, `v`, `a`, `q`, `e`, left/right/down and an unaccompanied 3 s `ArrowUp` hold all left the pre-input frame byte-identical. Only `Enter` (START) and `z` (A) changed it, and both produced the same blank; long holds, immediate A after START, delayed A, and START+DPAD combinations did not recover a recognisable frame. Raw per-variant hashes are in `tests/e2e-snes-real/artifacts/diagnostic-variants/*.json`.

## Honest claim scope

**Proven here:** pinned assets match their manifest digests; the shipped server/page serve the pinned loader and genuine built ROM with a real click gesture; EmulatorJS 4.2.3 starts, reports `gameUrl=/rom`, and keeps rendering frames with zero console/HTTP/request failures; the upstream-correct START/A input is the only input that changes the pre-input frame; the change is to a 2-colour blank in two independent clean browser sessions, confirmed by two capture methods.

**Not proven / explicitly out of scope:** this is **NOT** a Kiri gamecompose up product-path proof (no container was started); **NOT** config B; **NOT** Linux/Windows/SteamOS or PS3; **NOT** gamepad, audio, save/load, reconnect/blur or latency verification. No playability PASS is claimed for any target.

## Reproduce

From the repository root (only owned paths are touched):

```sh
tests/e2e-snes-real/run.sh
```

The script fetches and verifies the pinned assets, copies the shipped server/page to a temporary directory changing only the listen port, serves them on `127.0.0.1:5601`, runs the two fresh headed-Chrome sessions via `tests/e2e-snes-real/run.js`, and publishes the analysis with `tests/e2e-snes-real/analyze.py`. Set `PLAYER_PORT` to use a different port. It performs no container, daemon, network-post, push or merge action.

## Evidence index

- `examples/snes/evidence-real/run-20261128T0749Z/summary.json` — verdict and per-frame metrics.
- `examples/snes/evidence-real/run-20261128T0749Z/http-verification.json`, `server-digests.json`, `server.log` — asset and server provenance.
- `examples/snes/evidence-real/run-20261128T0749Z/session-1/`, `session-2/` — seven canvas PNGs each, `session.json` (timestamps, frame counters, EJS state, key map, errors, rAF cross-checks), `input-boundary.txt` (raw core-boundary log).
- `tests/e2e-snes-real/` — reproducible fetch/serve/drive/analyze scripts and diagnostic sweep logs.
