# Player evidence — `examples/nes/image/player.html`

**GC closeout item 159 (hy4 H6).** Read-only verification of the browser player for the `green.nes` fixture, with before/after emulator frames and an honest verdict.

> **Verdict: INCONCLUSIVE for playability.** The player loads, renders emulator frames, and one keyboard control was observed to reach the emulator in two fresh headless-browser sessions. This is narrow input-correlated evidence, **not** a playability pass. The surface remains **"contract-ready / unverified"** under `docs/PLAYER-UX.md` §10.2 and `tests/e2e-strategy/STRATEGY.md`. No claim of "playable", "working", controller support, audio, or latency is made here, and the changing background animation alone is not treated as evidence of input.

## 1. Scope, ownership, and method

- **Only file owned/created:** `docs/PLAYER-EVIDENCE.md`. No edits to `player.html`, `serve.py`, `jsnes.min.js`, the ROM, or any other repository file.
- **Read-only checks:** HTTP GETs, DOM inspection, canvas pixel readback, and synthetic key events against the unmodified page. No POST to `/checkpoint`; Save/Load were deliberately not exercised. No source, configuration, or asset was changed.
- **Question asked:** does `player.html` load, render frames, and accept input? Answer is split: load/render = evidenced; input = one control evidenced by a repeatable, input-correlated change; playability = not established.

## 2. Run identity

| Item | Value |
|---|---|
| Repository revision | `321e188727d82dca419181c143d700a8f66febc3` (branch `EnzoVezzaro/gc2-hy4-player`) |
| Run date/time | 2026-11-27 22:49–22:51 EST (UTC−5); per-frame UTC timestamps below |
| Host | macOS 26.6.2 (25G83); Python 3.14.7; Node v22.23.4 |
| Browser | Google Chrome for Testing 159.0.8154.6, headless, via Playwright 1.58.2 |
| ROM / fixture | `examples/nes/green.nes`, 24592 bytes, SHA-256 `ee19775092b9b94f4fd9db7d62a755f1d5522bbb2ce2c28e163c0009a4834b33` |
| Emulator asset | `examples/nes/image/jsnes.min.js`, 125207 bytes, SHA-256 `574f7181c68a3e26fd60744a09e9a7b671d1bc5a6a19f191d7362f10cd76578e` |
| Page under test | `examples/nes/image/player.html`, 3544 bytes, SHA-256 `757dd3e2d16ea03fff7e31a71dacd11dbcbcddbfce5108997e9b72abe543ee97` |
| Server under test | `examples/nes/image/serve.py`, SHA-256 `6f96b09713208e747e31bddd1021469800cb2e1b03907ba76946c5e0eb9414d1` |

**Server note (honest deviation):** `serve.py` hardcodes port 8080, which is occupied on this host by an unrelated `tunnel-client` process. The repository's `serve.py` was executed **unmodified through `runpy`** by a wrapper located outside the repo whose only change is the socket bind port (8080 → 18080). Routing, handlers, and all served bytes came from the real file. No repository file was altered to accommodate this.

## 3. Load and render checks

HTTP responses observed by the browser during both sessions:

| Path | Status | Bytes | Meaning |
|---|---|---|---|
| `/` | 200 | 3544 | player page served |
| `/jsnes.js` | 200 | 125207 | JSNES emulator asset served |
| `/rom` | 200 | 24592 | `green.nes` served |
| `/favicon.ico` | 404 | — | browser's automatic request; benign, not a player asset |

No page errors and no failed requests were recorded. One console error was the favicon 404 above; one console warning (`willReadFrequently`) was caused by the verification script's own `getImageData` readback, not by the player.

DOM reads before pressing Play:

- `document.title` = `8-Bit Table Tennis · Game Composer`; `<h1>` = `8-Bit Table Tennis`.
- `#start` enabled, label `Play`; `#save` and `#load` disabled; `#status` empty; zero canvases.
- Hint text: "Press Enter or Start to begin. Use Up/Down to move; press X or gamepad A to serve. Connect a gamepad before pressing Play, or use the keyboard."

DOM reads after a mouse click on `#start` (Play activated by mouse click; **not** by Enter — see §6):

- `#status` = `Playing · connect a controller or use the keyboard`.
- `#start` disabled; `#save` and `#load` enabled.
- One canvas in `#screen`, 256×240 internal pixels, 480×450 CSS pixels.
- `navigator.getGamepads()` reported zero connected pads, matching the keyboard-fallback status text.

Frame capture method: `canvas.toDataURL('image/png')` on the `#screen` canvas; SHA-256 computed on decoded PNG bytes; center pixel and distinct-colour count from `getImageData`; an 8×8 sample grid in session 1. These are **emulator display output (canvas)**, not host-window screenshots. Each frame contains exactly two colours — black plus one solid background colour — consistent with this fixture; the 8×8 grid for `before-2` was uniformly `[34, 14, 220]`.

## 4. Session 1 — every captured frame

Key input `x` held between `input-held-1` and `after-release`; capture intervals ~650–730 ms.

| Label | Timestamp (UTC) | SHA-256 | Bytes | Center RGB (px 128,120) |
|---|---|---|---|---|
| `before-1` (no input) | 2026-11-28T03:49:29.590Z | `a01e8b1379db302f3fc1a589c8d84b66a4936bc4f5768d2190b7cf7a3acc2def` | 2269 | `[188, 25, 0]` orange |
| `before-2` (no input) | 2026-11-28T03:49:30.327Z | `7b648eb2045c5b02ce4056b601f5293f318b6a671f53e9ea4b6138ce5c87beca` | 2273 | `[34, 14, 220]` blue |
| `input-held-1` (x down) | 2026-11-28T03:49:30.526Z | `7b648eb2045c5b02ce4056b601f5293f318b6a671f53e9ea4b6138ce5c87beca` | 2273 | `[34, 14, 220]` blue |
| `input-held-2` (x held) | 2026-11-28T03:49:31.260Z | `7b648eb2045c5b02ce4056b601f5293f318b6a671f53e9ea4b6138ce5c87beca` | 2273 | `[34, 14, 220]` blue |
| `after-release` (x up) | 2026-11-28T03:49:32.011Z | `35ec6cd7005cb7b8ae52058623124457f839b2e3035e5a16c9cf0e34390ef289` | 2273 | `[43, 244, 3]` green |

## 5. Session 2 — fresh-browser repeat

Same server, new browser context and page; ~700 ms sampling intervals, input held across three samples (~1.4 s).

| Label | Timestamp (UTC) | SHA-256 | Bytes | Center RGB (px 128,120) |
|---|---|---|---|---|
| `baseline-0` (no input) | 2026-11-28T03:50:34.374Z | `a01e8b1379db302f3fc1a589c8d84b66a4936bc4f5768d2190b7cf7a3acc2def` | 2269 | `[188, 25, 0]` orange |
| `baseline-1` (no input) | 2026-11-28T03:50:35.086Z | `7b648eb2045c5b02ce4056b601f5293f318b6a671f53e9ea4b6138ce5c87beca` | 2273 | `[34, 14, 220]` blue |
| `baseline-2` (no input) | 2026-11-28T03:50:35.799Z | `a01e8b1379db302f3fc1a589c8d84b66a4936bc4f5768d2190b7cf7a3acc2def` | 2269 | `[188, 25, 0]` orange |
| `held-0` (x down, +100 ms) | 2026-11-28T03:50:35.920Z | `a01e8b1379db302f3fc1a589c8d84b66a4936bc4f5768d2190b7cf7a3acc2def` | 2269 | `[188, 25, 0]` orange |
| `held-1` (x held) | 2026-11-28T03:50:36.632Z | `a01e8b1379db302f3fc1a589c8d84b66a4936bc4f5768d2190b7cf7a3acc2def` | 2269 | `[188, 25, 0]` orange |
| `held-2` (x held) | 2026-11-28T03:50:37.343Z | `a01e8b1379db302f3fc1a589c8d84b66a4936bc4f5768d2190b7cf7a3acc2def` | 2269 | `[188, 25, 0]` orange |
| `released-0` (x up, +700 ms) | 2026-11-28T03:50:38.063Z | `8eac34f7e690876eae4f759487aeb7f5e048e1920c2c7eec7262ba66cb89110d` | 2268 | `[255, 224, 0]` yellow |
| `released-1` (x up) | 2026-11-28T03:50:38.773Z | `35ec6cd7005cb7b8ae52058623124457f839b2e3035e5a16c9cf0e34390ef289` | 2273 | `[43, 244, 3]` green |

## 6. Input interpretation (why this is more than animation)

- `jsnes.min.js` contains the default keyboard map `88: [1, BUTTON_A, "X"]` — keyCode 88 (`x`) maps to NES controller 1 button A. `player.html` itself registers **no** `keydown` listener; the keyboard path comes from `jsnes.Browser` inside the emulator asset.
- `examples/nes/make_rom.py` documents "Hold A to freeze it on green": the ROM skips its background-colour increment while A is held.
- **Control (animation only):** with no input, the background changed on *every* sampled interval — orange → blue in session 1; orange → blue → orange in session 2. The cycling by itself proves only that the emulator is running and rendering.
- **Input-correlated observation:** while `x` was held, three consecutive frames in session 2 spanning ~1.4 s were byte-identical (same SHA-256, `a01e8b13…`); in session 1, two frames 734 ms apart were byte-identical (`7b648eb2…`). Equal-length no-input windows *always* changed; the hold windows did not. After `keyup x`, the background changed again in both sessions.
- Inference: the `x` keydown reached the NES A button through JSNES and altered the running game's behaviour. There was no instrumented read of `$4016` and no in-game counter or state signal, so this is an inference from a deterministic fixture response, not a direct register-level trace.
- Honest discrepancy: the fixture comment says "freeze it on green", but the frozen colour was orange in session 2 and blue in session 1 — the ROM freezes whichever colour is current, not necessarily green. The comment is imprecise; no fixture code was changed.

## 7. Embedded before/after frames (raw canvas PNGs, unmodified)

`before` = last no-input sample in session 2 (`baseline-1`, blue). `after` = final frame while `x` was held (`held-2`, orange, identical to the frame at keydown). `resumed` = first frame after release (`released-0`, yellow). Full checksums are in §5; images are embedded unchanged as data URIs so the evidence is self-contained in this owned file.

<details>
<summary>before — s2-baseline-1.png (SHA-256 7b648eb2045c5b02ce4056b601f5293f318b6a671f53e9ea4b6138ce5c87beca)</summary>

![before frame](data:image/png;base64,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)

</details>

<details>
<summary>after — s2-held-2.png (SHA-256 a01e8b1379db302f3fc1a589c8d84b66a4936bc4f5768d2190b7cf7a3acc2def)</summary>

![after frame](data:image/png;base64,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)

</details>

<details>
<summary>resumed after release — s2-released-0.png (SHA-256 8eac34f7e690876eae4f759487aeb7f5e048e1920c2c7eec7262ba66cb89110d)</summary>

![resumed frame](data:image/png;base64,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)

</details>

## 8. What was not verified — honest verdict

Not exercised, therefore not claimed:

- **Gamepad/physical controller.** No pad was connected (`getGamepads()` = 0); the gamepad polling branch in `player.html` was not driven by a real device. No controller compatibility claim.
- **"Press Enter or Start to begin".** Play was activated by a mouse click on `#start`. JSNES maps Enter to in-game `BUTTON_START`, but keyboard activation of the Play button was not tested.
- **Up/Down movement, X-to-serve semantics.** Only the A-button freeze response in this fixture was observed; the page's "Up/Down to move; X to serve" hint was not validated as gameplay.
- **Audio, pause/resume/restart/exit, error codes, device reconnect, blur/visibility, latency.** None were tested.
- **Save/Load and `/checkpoint`.** Buttons became enabled but were not used; this was a read-only check.
- **Audio/visual quality or "works" claim.** Two-colour canvas output is fixture output, not a quality assessment.

Per `docs/PLAYER-UX.md` §10.1–10.2 and `tests/e2e-strategy/STRATEGY.md`, most required E2E scenarios remain unrun, so the playability status is **INCONCLUSIVE** and the player surface is **contract-ready / unverified**. The evidence supports only this narrow statement: *on macOS 26.6.2 with headless Chrome for Testing 159, the unmodified page served by the repository's `serve.py` loaded, rendered emulator canvas frames from `green.nes`, and one keyboard control (`x` → NES A) produced a repeatable, input-correlated freeze across two fresh sessions.* Changing animation alone is explicitly excluded as proof.

## 9. Reproduction

```sh
# From the repo root, with port 8080 free (or use a port-relocating wrapper as in §2):
export GAMECOMPOSER_EMULATOR_SOURCE="$PWD/examples/nes/image/jsnes.min.js"
python3 examples/nes/image/serve.py "$PWD/examples/nes/green.nes"

# In a separate shell, with Playwright's Chrome for Testing available:
# 1. page.goto('http://127.0.0.1:8080/'); assert title and pre-Play DOM.
# 2. page.click('#start'); wait for '#screen canvas' and status containing 'Playing'.
# 3. capture canvas.toDataURL('image/png') every ~700 ms with no input (3 frames).
# 4. page.keyboard.down('x'); capture 3 frames ~700 ms apart; page.keyboard.up('x');
#    capture 2 more frames ~700 ms apart.
# 5. SHA-256 each decoded PNG and compare center RGB via getImageData(128,120,1,1).
```

Raw PNG captures and JSON logs were generated in a host temp directory outside the repository during this run; the frames embedded in §7 are the durable copies. No repository artifact beyond this document was created or modified.
