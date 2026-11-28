# Desktop App owner-acceptance E2E (Item 159, W2)

Run date: 2026-11-28 (UTC timestamps are in each `report.json`). Code under test: SNES at `4bab7f6` (origin/main with W1's port and readiness fix); NES rerun at `b3e5644` (adds `3adec15`, which restores the jsnes player). Desktop app `game-composer-desktop-shell` 0.1.0, Electron 38.8.6 / Chrome 140.0.7339.249, Python 3.12.9 from `.venv` (`pip install -e .` of this worktree) via `GAMECOMPOSER_PYTHON`.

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
| 2. NES: 8-Bit Table Tennis (jsnes 2.1.0, template 02) | **PASS** (2/2 sessions, rerun at `b3e5644`) | After the jsnes player was restored, the real ROM shows its title screen ("8-BIT TABLE TENNIS / PUSH START"). This frame does not change while idle. Mapped Start, A and D-pad input moves it to the in-game court with a scoreboard (`01 00`) and the ball, changing 19.8% of pixels against 0% idle. The first run at `4bab7f6` was a **FAIL** (see F1, now fixed). |

The only PASS is Test 2 (NES).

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
| NES s1 (rerun) | `gc-c49ce1883364-nes` | 2026-11-28T15:42:53.335Z | 15:42:51.920Z | `sha256:f45cbdd5bac7…468d` |
| NES s2 (rerun) | `gc-c49ce1883364-nes` | 2026-11-28T15:43:21.500Z | 15:43:21.319Z | `sha256:f45cbdd5bac7…468d` |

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
| NES | `Enter` | `ArrowUp`, `ArrowDown` | `x` (the jsnes.Browser keyboard layout: arrows, X=A, Z=B, Enter=Start) |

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

**NES rerun at `b3e5644` (both sessions are byte-identical):** each session clicks the player's **Play** button, a real trusted click, before the idle control starts.

| Frame | sha256 | Colours (distinct / ≥0.1%) | Dominant colour share |
|---|---|---|---|
| 10 idle start | `8b7a3e4f6dcc…` | 5 / 5 | 0.869 |
| 11 idle end | `8b7a3e4f6dcc…` | 5 / 5 | 0.869 |
| 21 after input | `3a3571bd5a93…` | 7 / 4 | 0.927 |
| 22 settled | `3a3571bd5a93…` | 7 / 4 | 0.927 |

- **Idle change: 0 pixels.** **Input change: 19.84% of pixels.**
- The page requested `/jsnes.js` and `/rom`, and `typeof window.jsnes === 'object'`.
- Frame 10 is the ROM's own title screen and frame 22 is its in-game court, checked by eye.
- The element screenshot crops a few pixels on the left edge, so "PLAYER 1" reads as "LAYER 1". This is cosmetic.
- The first NES run at `4bab7f6` (paddle-game page, no jsnes or `/rom`, 0.93% input change) is recorded under F1. Its artifacts were replaced by this rerun.

## Failures found, with reproduction steps

### F1: NES player does not emulate the ROM (FIXED on main by `3adec15`; Test 2 now passes)

This was a regression, outside W2's ownership, so W2 did not edit it.

`examples/nes/image/player.html` and the NES templates' copies (01–05, 10; all identical, md5 `29515c94…`) were rewritten in commit `1a038ea` ("Add deterministic canvas player surface"). The rewrite turned the page into a self-contained canvas paddle game. The page before it, `1a038ea^:examples/nes/image/player.html`, did load `/jsnes.js`, `fetch('/rom')` and `new jsnes.Browser(...)`. That earlier page is the one behind the narrow host-local NES PASS in `examples/nes/REAL-GAME-PLAYABILITY.md` (`250897e`).

To reproduce:

1. Open template 02 in the app and press **Up**.
2. Open the URL.
3. In DevTools, `performance.getEntriesByType('resource')` lists neither `/jsnes.js` nor `/rom`.

The fix is to restore a jsnes-backed player that keeps the keyboard and gamepad mapping, then rerun `node tests/e2e-desktop/run.cjs nes 2`.

### F4: `up` reuses a stale image after the build context changes (runtime, W1's area, not edited)

`gamecomposer/runtime.py` `_build_if_needed` returns early whenever `kiri image inspect <tag>` succeeds. As a result, a project that has run before keeps its old image after its `image/` folder changes. The service fingerprint covers the manifest only, not the build context.

To reproduce:

1. Run template 02 once at `4bab7f6`.
2. Fast-forward to `b3e5644`.
3. Press **Up** in the app.
4. The player still serves the old paddle-game page.

Workaround used here: `kiri image rm gamecomposer-c49ce1883364-nes:local`. That tag is specific to this worktree, and this run had created it earlier. The app's **Up** then rebuilt the image (new ID `sha256:f45cbdd5…`).

Suggested fix: include a hash of the build context in the image tag or a label, and rebuild when it differs.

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
- **Desktop unit tests:** `npm --prefix desktop test` (81 passed, 0 failed) and `npm --prefix desktop run check` (clean) are contract-level checks and do not show playability.
