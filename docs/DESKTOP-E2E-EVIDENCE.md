# Desktop App owner-acceptance E2E (Item 159, W2)

Run date: 2026-11-28 (UTC timestamps are in each `report.json`). Code under test: `4bab7f6` (origin/main with W1's port and readiness fix). Desktop app `game-composer-desktop-shell` 0.1.0, Electron 38.8.6 / Chrome 140.0.7339.249, Python 3.12.9 from `.venv` (`pip install -e .` of this worktree) via `GAMECOMPOSER_PYTHON`.

Harness: `tests/e2e-desktop/run.cjs` (Playwright-core 1.65.1 `_electron`), with profiles in `profiles.cjs` and PNG statistics in `png.cjs`. Raw evidence for each test is in `tests/e2e-desktop/artifacts/<test>/report.json`, plus `session-N/session.json` and PNGs.

```sh
node tests/e2e-desktop/run.cjs snes 2   # Test 1 substitute: Pocket Bugs
node tests/e2e-desktop/run.cjs nes 2    # Test 2: 8-Bit Table Tennis
```

## Verdicts

| Test | Verdict | Reason |
|---|---|---|
| 1. SNES: Super Mario Bros. 3 (SNES All-Stars) | **BLOCKED** | No owner-supplied dump on this device (searched `*.sfc` / `*.smc`). This run downloaded no commercial ROM. It needs a ROM provided by the owner. |
| 1. SNES substitute: Pocket Bugs (EmulatorJS 4.2.3 snes9x, URL source, port 8080) | **FAIL** (2/2 sessions) | The app flow, the Kiri container and the core start all work. A recognisable 14-colour garden frame renders. The first mapped input (Start) turns the output to pure black (0,0,0), and it stays black while the emulator frame counter keeps advancing. The PASS gate needs a non-blank in-game frame after input, so this fails. |
| 2. NES: 8-Bit Table Tennis (jsnes 2.1.0, template 02) | **FAIL** (2/2 sessions) | The app flow and the Kiri container work, but the shipped player page never loads jsnes and never requests `/rom`. Its canvas is a hand-written JavaScript paddle game. No ROM is emulated, so the frames are not frames of the game. |

Nothing here is marked PASS.

## What is proven, and how

### A. UI-driven proof (real app, real clicks)

Each session launches the Electron app fresh. It records `app-01-project-view.png`, `app-02-running.png` and `app-03-after-down.png`.

1. Wait for the runtime chip. Screenshots show `Python 3.12.9 · GAMECOMPOSER_PYTHON`.
2. Open the project:
   - **NES:** a real click on template card `02-nes-local-homebrew`.
   - **SNES:** a real click on **Open file…**. The native file dialog is the one stubbed step: `dialog.showOpenDialog` returns `examples/snes/gamecomposer.yml`.
3. A real click on the row's **Up** button. The app has no button labelled "Launch"; **Up** is the per-row launch action. The row reaches **Running** with a URL and Health `responding`.
4. A real click on the player URL in the row. The app calls `shell.openExternal(url)`. For automation, that call was replaced in the main process so it opens the same URL in an Electron window Playwright can drive, and the URL is recorded (`openedUrls`). The URL comes from the app; only the browser that opens it differs.
5. A real click on **Down**. The row shows **Stopped**, and Kiri no longer lists the container (`containerAbsentAfter: true`). No session needed the forced-cleanup safety net (`cleanupForced` absent).

### B. Kiri proof

Each session checked that the container was absent before **Up**. The table shows the `kiri container inspect` result after the UI reported Running.

| Session | Container | StartedAt (UTC) | Up clicked (UTC) | Image ID |
|---|---|---|---|---|
| SNES s1 | `gc-fb63f5655c2f-snes` | 2026-11-28T15:34:26.864Z | 15:34:26.670Z | `sha256:55b0fc28c67c…f618` |
| SNES s2 | `gc-fb63f5655c2f-snes` | 2026-11-28T15:35:00.528Z | 15:35:00.342Z | `sha256:55b0fc28c67c…f618` |
| NES s1 | `gc-c49ce1883364-nes` | 2026-11-28T15:35:42.136Z | 15:35:39.867Z | `sha256:1d674a680a9b…56d1` |
| NES s2 | `gc-c49ce1883364-nes` | 2026-11-28T15:36:06.806Z | 15:36:06.623Z | `sha256:1d674a680a9b…56d1` |

- In every session, StartedAt is later than both the session start and the Up click (`freshStart: true`).
- These images are built locally, so they have no registry digest (`RepoDigests: []`). The image ID is the content digest.
- The only containers touched were the ones derived from this worktree's config paths. Earlier containers `gc-c3936b76d0a4-nes`, `gc-2fd5246ce9d1-nes` and `gc-e7b05b83e5f0-nes` were left alone.

### C. Input-correlated frame proof

Frames are element screenshots of the emulator canvas. In each session the sequence was:

1. Idle control: frame `10`, wait one interval with no input, frame `11`.
2. Frame `20`, then the mapped controls are sent with trusted keyboard events over the same interval, then frame `21`.
3. After a settle period, frame `22`.

Mapped controls, from `controls.mapping` (`start: start`, `dpad: dpad`, `a: south`), sent as keys:

| Test | Start | D-pad | A |
|---|---|---|---|
| SNES | `Enter` | `ArrowUp`, `ArrowRight` | `z` |
| NES | `Enter` | `ArrowUp`, `ArrowDown` | `x` (serve) |

For SNES, the EmulatorJS key map read from `EJS_emulator.defaultControllers` confirms 3=enter, 4–7=arrows, 8=z.

**SNES (both sessions are byte-identical):**

| Frame | sha256 | Colours (distinct / ≥0.1%) | Dominant colour share | Core frame counter |
|---|---|---|---|---|
| 10 idle start | `fbe462ff3c32…423b` | 14 / 14 | 0.387 | 253 / 249 |
| 11 idle end | `fbe462ff3c32…423b` | 14 / 14 | 0.387 | 683 / 681 |
| 21 after input | `66ddfcb784b4…d90f` | 2 / 2 | 0.998 | 1125 / 1123 |
| 22 settled | `66ddfcb784b4…d90f` | 2 / 2 | 0.998 | 1375 / 1374 |

- **Idle change: 0 pixels.** The frame counter advanced by about 430, so the core is running, not halted.
- **Input change: 66.2% of pixels.** The change is clearly correlated with input, but the post-input frame is blank.
- The "2 colours" are black game output plus a 2-pixel strip of page background.
- `snes9x` core loaded and `/rom` fetched: confirmed from the page's resource timing.

**NES (both sessions):**

- Idle change: 0 pixels.
- Input change: 0.93–0.95% of pixels, or 1.05–1.07% after settling. The paddle moves and the ball is served.
- Requests from the page: no `/jsnes.js`, no `/rom`. `typeof window.jsnes === 'undefined'`. The page's only script is inline.
- So the change is real and input-correlated, but it comes from a JavaScript game, not an emulated ROM.

## Failures found, with reproduction steps

### F1: NES player does not emulate the ROM (blocks Test 2)

This is a regression, and it is outside W2's ownership, so it was not edited.

`examples/nes/image/player.html` and the NES templates' copies (01–05, 10; all identical, md5 `29515c94…`) were rewritten in commit `1a038ea` ("Add deterministic canvas player surface"). The rewrite turned the page into a self-contained canvas paddle game. The page before it, `1a038ea^:examples/nes/image/player.html`, did load `/jsnes.js`, `fetch('/rom')` and `new jsnes.Browser(...)`. That earlier page is the one behind the narrow host-local NES PASS in `examples/nes/REAL-GAME-PLAYABILITY.md` (`250897e`).

To reproduce:

1. Open template 02 in the app and press **Up**.
2. Open the URL.
3. In DevTools, `performance.getEntriesByType('resource')` lists neither `/jsnes.js` nor `/rom`.

The fix is to restore a jsnes-backed player that keeps the keyboard and gamepad mapping, then rerun `node tests/e2e-desktop/run.cjs nes 2`.

### F2: Pocket Bugs turns black after Start (blocks the Test 1 substitute)

This is in the game or core, not in the desktop app.

To reproduce:

1. Open the player.
2. Click **START GAME**, wait 5 s, then press `Enter`.
3. The output is 100% black and stays black. The frame counter keeps running.

What has been ruled out:

- **The rendering path.** The same result happens with `snes9x-legacy-wasm` (the default) and with `snes9x-wasm` forced through `EJS_defaultOptions = { webgl2Enabled: 'enabled' }`. That run used `tests/e2e-desktop/diagnostics/snes-core-variant.cjs` against a container started from the CLI. It was a diagnostic run only, and the diagnostic does not count as acceptance evidence.
- **Other buttons.** Earlier sweeps (`tests/e2e-snes-real/artifacts/diagnostic-variants`, P5.3 in `docs/EVIDENCE-SWARM.md`) found that only Start and A change the frame, and both lead to the same blank.

A different legal SNES title, or an owner-provided ROM, is needed for an SNES PASS.

### F3: Player UX issue found while driving it (harness worked around it, not fixed)

In a window too short to show the whole player (about 900 px tall), the first real click on EmulatorJS **START GAME** does nothing. The `mousedown` focuses the page and scrolls it, so the `click` lands on `.ejs_parent` instead of the button. This was confirmed with capture-phase listeners: `pointerdown` and `mousedown` hit `ejs_start_button`, while `click` hit `ejs_parent`. A second click works.

The harness opens the player at 960×1000 and retries the trusted click up to 3 times. It recorded 1 click in each official session. `examples/snes/image/player.html` is not owned by W2.

## Mocked, stubbed or log-only (not proof of play)

- **Native file dialog (SNES open):** the result was stubbed. The **Open file…** click and the validation that followed were real.
- **`shell.openExternal`:** redirected to an Electron window. The URL is the one the app produced.
- **Image digest:** a local image ID, not a registry digest.
- **Diagnostics:** `tests/e2e-desktop/diagnostics/*` and the CLI-started diagnostic containers are not acceptance evidence. They were removed with `gamecompose down`.
- **Desktop unit tests:** `npm --prefix desktop test` (all passed, 0 failed) and `npm --prefix desktop run check` (clean) are contract-level checks and do not show playability.
