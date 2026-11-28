# NES REAL GAME — host-local playability evidence (Item 159)

**Verdict: PASS, within the narrow scope below.** The SHIPPED `examples/nes/image/player.html`, the committed `examples/nes/image/jsnes.min.js`, and the REAL pinned mike42 *8bit-table-tennis* cartridge were driven on a host-local HTTP server with real Playwright keyboard input. Two fresh browser contexts each produced a recognisable in-game change correlated with the input. This is **not** a Kiri product-path PASS and **not** a broader platform PASS; see "Verdict scope" at the end.

- Base (unchanged): `93f46a6ec78004d70a73213e141b7c926ed5edaf`, branch `EnzoVezzaro/gc2-hy4-player`. Only the new owned files were added; no existing file was modified.
- Run window: `2026-11-28T06:40:41.988Z` → `2026-11-28T06:41:00.469Z` (UTC). Host: macOS, localhost only. Real installed Playwright at `/Users/mac/.local/lib/node_modules/playwright`, Chromium `156.0.8078.4`, headless.
- Harness: `tests/e2e-nes-real/fetch-rom.py`, `run.js`, `analyze.py`, `diagnose.js`, `make-report.py` and their artifacts.
- Prior committed `examples/nes/green.nes` is the synthetic palette-probe ROM (`ee1977…4b33`, 24,592 bytes) and its evidence remains INCONCLUSIVE. It was not used, served or cited as playability proof here.

## 1. Real-cartridge fetch and independent verification

- Pinned URL: `https://github.com/mike42/8bit-table-tennis/releases/download/v1.0/table_tennis_v1.0.nes`
- Fetch: HTTP `200`, curl exit `0`, verified at `2026-11-28T06:37:00.886Z`.
- Independent `hashlib.sha256` over the full downloaded body: `05122457672f95fcf2ee518c3f37e506617725c2d031100b1b1c8b7785068ea3` (pinned: `05122457672f95fcf2ee518c3f37e506617725c2d031100b1b1c8b7785068ea3`) → match `True`.
- Size: `40976` bytes (pinned: `40976`) → match `True`.
- iNES magic: `4e45531a` (`'NES\x1a'`). Saved as `examples/nes/evidence-real/table_tennis_v1.0.nes`, re-hashed after save: `05122457672f95fcf2ee518c3f37e506617725c2d031100b1b1c8b7785068ea3`, `40976` bytes.
- Outcome: `VERIFIED_REAL_GAME`. No substitute ROM was used.

## 2. Server: unmodified `serve.py`, only the port literal changed

`serve.py` was copied to a temporary directory outside the repo; the **only** text change was `("0.0.0.0",8080)` → `("0.0.0.0",56368)`. Because the server resolves `player.html` and `JSNES-LICENSE` relative to `__file__`, those two committed files were exposed as symlinks to the repository files. `GAMECOMPOSER_EMULATOR_SOURCE` pointed at the committed `examples/nes/image/jsnes.min.js`; `argv[1]` was the real ROM in the owned evidence dir. No repository file was edited or copied over.

```diff
--- /Users/mac/orca/workspaces/game-composer/gc2-hy4-player/examples/nes/image/serve.py	2026-11-27 22:36:41
+++ /var/folders/lt/lfbc4_451gg2pb0vvbz8lc4m0000gn/T/nes-real-game-SfIGdy/serve.py	2026-11-28 01:40:41
@@ -49,4 +49,4 @@
         self.end_headers()
         self.wfile.write(data)
 
-ThreadingHTTPServer(("0.0.0.0",8080),Player).serve_forever()
+ThreadingHTTPServer(("0.0.0.0",56368),Player).serve_forever()
```

| Object | Bytes | SHA-256 |
|---|---:|---|
| committed `serve.py` (unmodified) | 1997 | `6f96b09713208e747e31bddd1021469800cb2e1b03907ba76946c5e0eb9414d1` |
| temp `serve.py` copy (port only) | 1997 | `bdae96f6efbee002f5fd3b9a7fde0635aa716b06e1414ca575d3a94d9716b43f` |
| committed blob for `/` | 3544 | `757dd3e2d16ea03fff7e31a71dacd11dbcbcddbfce5108997e9b72abe543ee97` |
| committed blob for `/rom` | 40976 | `05122457672f95fcf2ee518c3f37e506617725c2d031100b1b1c8b7785068ea3` |
| committed blob for `/jsnes.js` | 125207 | `574f7181c68a3e26fd60744a09e9a7b671d1bc5a6a19f191d7362f10cd76578e` |
| committed blob for `/license` | 10758 | `530136cec696ac1fcdeb792a77472cb273f9f814ad0ed795dccdc95db7423e0a` |

| GET | Status | Body bytes | Response SHA-256 | Digest match |
|---|---:|---:|---|---|
| `/` | 200 | 3544 | `757dd3e2d16ea03fff7e31a71dacd11dbcbcddbfce5108997e9b72abe543ee97` | True |
| `/rom` | 200 | 40976 | `05122457672f95fcf2ee518c3f37e506617725c2d031100b1b1c8b7785068ea3` | True |
| `/jsnes.js` | 200 | 125207 | `574f7181c68a3e26fd60744a09e9a7b671d1bc5a6a19f191d7362f10cd76578e` | True |
| `/license` | 200 | 10758 | `530136cec696ac1fcdeb792a77472cb273f9f814ad0ed795dccdc95db7423e0a` | True |

`/rom` matches the pinned real game: `True`. All `11` server log lines are HTTP 200; no 4xx/5xx. Raw telemetry: `tests/e2e-nes-real/artifacts/http-verification.json`, `tests/e2e-nes-real/artifacts/server.log`.

## 3. Real keyboard input — exact keys and jsnes buttons

The committed emulator itself attaches `document` key listeners; `player.html` was **not edited**. Verified snippet from `examples/nes/image/jsnes.min.js`: `document.addEventListener("keydown",this.keyboard.handleKeyDown)`. Default map extracted from the same committed file:

```js
const ht={88:[1,o.BUTTON_A,"X"],89:[1,o.BUTTON_B,"Y"],90:[1,o.BUTTON_B,"Z"],17:[1,o.BUTTON_SELECT,"Right Ctrl"],13:[1,o.BUTTON_START,"Enter"],38:[1,o.BUTTON_UP,"Up"],40:[1,o.BUTTON_DOWN,"Down"],37:[1,o.BUTTON_LEFT,"Left"],39:[1,o.BUTTON_RIGHT,"Right"],83:[1,o.BUTTON_TURBO_A,"S"],65:[1,o.BUTTON_TURBO_B,"A"],103:[2,o.BUTTON_A,"Num-7"],105:[2,o.BUTTON_B,"Num-9"],99:[2,o.BUTTON_SELECT,"Num-3"],97:[2,o.BUTTON_START,"Num-1"],104:[2,o.BUTTON_UP,"Num-8"],98:[2,o.BUTTON_DOWN,"Num-2"],100:[2,o.BUTTON_LEFT,"Num-4"],102:[2,o.BUTTON_RIGHT,"Num-6"]};class rt
```

| Key used in this run | jsnes button | Player |
|---|---|---:|
| `88 (X)` | player 1 BUTTON_A | 1 |
| `89 (Y)` | player 1 BUTTON_B | 1 |
| `90 (Z)` | player 1 BUTTON_B | 1 |
| `17 (Right Ctrl)` | player 1 BUTTON_SELECT | 1 |
| `13 (Enter)` | player 1 BUTTON_START | 1 |
| `38 (ArrowUp)` | player 1 BUTTON_UP | 1 |
| `40 (ArrowDown)` | player 1 BUTTON_DOWN | 1 |
| `37 (ArrowLeft)` | player 1 BUTTON_LEFT | 1 |
| `39 (ArrowRight)` | player 1 BUTTON_RIGHT | 1 |
| `83 (S)` | player 1 BUTTON_TURBO_A | 1 |
| `65 (A)` | player 1 BUTTON_TURBO_B | 1 |

Each real key was **held** for several 170 ms sampling steps. An initial experiment with instantaneous `keyboard.press()` sent key-down and key-up inside one event-loop tick; a ~16 ms NES frame can miss that pulse, and the screen never left the static title. That honest negative run is preserved at `tests/e2e-nes-real/artifacts/instantaneous-press-run/` and is **not** counted as proof. Holding the keys is what real players do and is what produced the results below.

## 4. Two fresh browser sessions

Each session used `browser.newContext()` with no `storageState` and no carried storage, a new page, the real shipped `#start` ("Play") button, and a wait for `#screen canvas` with `width > 0` plus status containing `Playing`. Both sessions report zero page errors, zero console errors, zero HTTP ≥400 and zero failed requests.

| Session | Opened (UTC) | Playing (UTC) | Status | Canvas intrinsic / CSS | page err | console err | HTTP ≥400 | failed req | crashes |
|---:|---|---|---|---|---:|---:|---:|---:|---:|
| 1 | `2026-11-28T06:40:43.259Z` | `2026-11-28T06:40:43.720Z` | Playing · connect a controller or use the keyboard | 256×240 / 480×450 | 0 | 0 | 0 | 0 | 0 |
| 2 | `2026-11-28T06:40:52.051Z` | `2026-11-28T06:40:52.148Z` | Playing · connect a controller or use the keyboard | 256×240 / 480×450 | 0 | 0 | 0 | 0 | 0 |

| Session | Exact colours min→max (raw canvas) | 4px-downsample colours min→max | All frames one fill | DOM key events | jsnes controller calls | Non-zero pixel diffs / 32 | Input-window diffs with changes |
|---:|---|---|---|---:|---:|---:|---:|
| 1 | 4→6 | 4→6 | False | 8 | 8 | 6 / 32 | 2 |
| 2 | 4→6 | 4→6 | False | 8 | 8 | 6 / 32 | 2 |

Both sessions observed the same real key events and the same jsnes button calls:

| Real key | keyCode | DOM events | jsnes call | Button constant |
|---|---:|---|---|---|
| `Enter` | 13 | keydown + keyup | buttonDown + buttonUp | BUTTON_START = 3 |
| `x` | 88 | keydown + keyup | buttonDown + buttonUp | BUTTON_A = 0 |
| `ArrowDown` | 40 | keydown + keyup | buttonDown + buttonUp | BUTTON_DOWN = 5 |
| `ArrowUp` | 38 | keydown + keyup | buttonDown + buttonUp | BUTTON_UP = 4 |

### Session 1 — frames

Every row: element-screenshot PNG and raw intrinsic-canvas PNG captured back-to-back, with exact SHA-256 of each; `Δpx` is the exact-RGB change from the previous raw canvas frame (of 61,440 pixels). Full machine-readable timestamps and diffs: `tests/e2e-nes-real/artifacts/sessions.json` and `analysis.json`.

| # | Label | Captured (UTC) | t (ms) | Canvas px | Colours exact / down4 | Raw canvas SHA-256 | Element PNG SHA-256 | Δpx | Δ bbox |
|---:|---|---|---:|---|---:|---|---|---:|---|
| 0 | `title-idle-000` | `2026-11-28T06:40:43.895Z` | 175 | 256×240 | 4 / 4 | `c8b9aac67c777407c998fc719dc810806fe69c1faf440b6ebc68fdc1e116d50a` | `73bd9ad0c4de2251150e2b4ecc08dc7585380ae35213ff34298a25edb5ee00f7` | 0 | — |
| 1 | `title-idle-170` | `2026-11-28T06:40:44.149Z` | 429 | 256×240 | 4 / 4 | `c8b9aac67c777407c998fc719dc810806fe69c1faf440b6ebc68fdc1e116d50a` | `73bd9ad0c4de2251150e2b4ecc08dc7585380ae35213ff34298a25edb5ee00f7` | 0 | — |
| 2 | `title-idle-340` | `2026-11-28T06:40:44.394Z` | 674 | 256×240 | 4 / 4 | `c8b9aac67c777407c998fc719dc810806fe69c1faf440b6ebc68fdc1e116d50a` | `73bd9ad0c4de2251150e2b4ecc08dc7585380ae35213ff34298a25edb5ee00f7` | 0 | — |
| 3 | `enter-down-510` | `2026-11-28T06:40:44.651Z` | 931 | 256×240 | 6 / 5 | `ed6a1a75c516a08ecf5713abef7b9fdce0669402e5de51e5226b360e8337911c` | `a234f8e753dc9e4caec29fd6f5800cfc7c85d083784d10b8b1012456e273e61f` | 12168 | 8,8,248,232 |
| 4 | `enter-held-680` | `2026-11-28T06:40:44.897Z` | 1177 | 256×240 | 6 / 5 | `ed6a1a75c516a08ecf5713abef7b9fdce0669402e5de51e5226b360e8337911c` | `a234f8e753dc9e4caec29fd6f5800cfc7c85d083784d10b8b1012456e273e61f` | 0 | — |
| 5 | `enter-held-850` | `2026-11-28T06:40:45.151Z` | 1431 | 256×240 | 6 / 5 | `ed6a1a75c516a08ecf5713abef7b9fdce0669402e5de51e5226b360e8337911c` | `a234f8e753dc9e4caec29fd6f5800cfc7c85d083784d10b8b1012456e273e61f` | 0 | — |
| 6 | `enter-up-1020` | `2026-11-28T06:40:45.403Z` | 1683 | 256×240 | 6 / 5 | `ed6a1a75c516a08ecf5713abef7b9fdce0669402e5de51e5226b360e8337911c` | `a234f8e753dc9e4caec29fd6f5800cfc7c85d083784d10b8b1012456e273e61f` | 0 | — |
| 7 | `after-enter-1190` | `2026-11-28T06:40:45.663Z` | 1943 | 256×240 | 6 / 5 | `ed6a1a75c516a08ecf5713abef7b9fdce0669402e5de51e5226b360e8337911c` | `a234f8e753dc9e4caec29fd6f5800cfc7c85d083784d10b8b1012456e273e61f` | 0 | — |
| 8 | `after-enter-1360` | `2026-11-28T06:40:45.918Z` | 2198 | 256×240 | 6 / 5 | `ed6a1a75c516a08ecf5713abef7b9fdce0669402e5de51e5226b360e8337911c` | `a234f8e753dc9e4caec29fd6f5800cfc7c85d083784d10b8b1012456e273e61f` | 0 | — |
| 9 | `x-down-1530` | `2026-11-28T06:40:46.170Z` | 2450 | 256×240 | 6 / 6 | `1833c9497656224f27f57b29f866fec5b2c6b97e3c9fe30c4da3573f02b40d2c` | `689093a65f6c87bb714a4072151109cc245c8fc9ff830becbdad19d1575356a0` | 88 | 124,117,158,138 |
| 10 | `x-held-1700` | `2026-11-28T06:40:46.412Z` | 2692 | 256×240 | 6 / 5 | `cde84b26d63837202dec71400f01ae8d21dbad9b0c5e014eec1f5510be1ae2d9` | `81cae235f4ac849551287d9c7c7a67591a0ba7611608883b54cfa79fa3c7337a` | 88 | 150,130,188,153 |
| 11 | `x-held-1870` | `2026-11-28T06:40:46.668Z` | 2948 | 256×240 | 6 / 4 | `9559304dabef1ba52d168de8cc71588223e534c09fb3f2759331ecaa5b5d48da` | `23444b615720bf3edddc066b5ca78f486c541c82add2d0376d3a8c5ee7a85cf1` | 88 | 180,145,218,168 |
| 12 | `x-held-2040` | `2026-11-28T06:40:46.917Z` | 3197 | 256×240 | 6 / 4 | `4d5e9832ff56f867e1da1f9b37f7f225169be0319cdddf707d871e631c683625` | `c58eed5cc3758696f4ef389db67c37a601b8858ec6e031a272d65e594400b887` | 113 | 112,16,248,184 |
| 13 | `x-up-2210` | `2026-11-28T06:40:47.171Z` | 3451 | 256×240 | 6 / 4 | `4d5e9832ff56f867e1da1f9b37f7f225169be0319cdddf707d871e631c683625` | `c58eed5cc3758696f4ef389db67c37a601b8858ec6e031a272d65e594400b887` | 0 | — |
| 14 | `after-x-2380` | `2026-11-28T06:40:47.434Z` | 3714 | 256×240 | 6 / 4 | `4d5e9832ff56f867e1da1f9b37f7f225169be0319cdddf707d871e631c683625` | `c58eed5cc3758696f4ef389db67c37a601b8858ec6e031a272d65e594400b887` | 0 | — |
| 15 | `after-x-2550` | `2026-11-28T06:40:47.680Z` | 3960 | 256×240 | 6 / 4 | `4d5e9832ff56f867e1da1f9b37f7f225169be0319cdddf707d871e631c683625` | `c58eed5cc3758696f4ef389db67c37a601b8858ec6e031a272d65e594400b887` | 0 | — |
| 16 | `after-x-2720` | `2026-11-28T06:40:47.936Z` | 4216 | 256×240 | 6 / 4 | `4d5e9832ff56f867e1da1f9b37f7f225169be0319cdddf707d871e631c683625` | `c58eed5cc3758696f4ef389db67c37a601b8858ec6e031a272d65e594400b887` | 0 | — |
| 17 | `arrowdown-down-2890` | `2026-11-28T06:40:48.188Z` | 4468 | 256×240 | 6 / 4 | `4d5e9832ff56f867e1da1f9b37f7f225169be0319cdddf707d871e631c683625` | `c58eed5cc3758696f4ef389db67c37a601b8858ec6e031a272d65e594400b887` | 0 | — |
| 18 | `arrowdown-held-3060` | `2026-11-28T06:40:48.431Z` | 4711 | 256×240 | 6 / 4 | `4d5e9832ff56f867e1da1f9b37f7f225169be0319cdddf707d871e631c683625` | `c58eed5cc3758696f4ef389db67c37a601b8858ec6e031a272d65e594400b887` | 0 | — |
| 19 | `arrowdown-held-3230` | `2026-11-28T06:40:48.685Z` | 4965 | 256×240 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | `d9f6e3dc7e5dfdffa6465644c1fe91c647d6876eab9db23f9596d8dd4b26f563` | 80 | 124,117,248,184 |
| 20 | `arrowdown-held-3400` | `2026-11-28T06:40:48.926Z` | 5206 | 256×240 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | `d9f6e3dc7e5dfdffa6465644c1fe91c647d6876eab9db23f9596d8dd4b26f563` | 0 | — |
| 21 | `arrowdown-up-3570` | `2026-11-28T06:40:49.183Z` | 5463 | 256×240 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | `d9f6e3dc7e5dfdffa6465644c1fe91c647d6876eab9db23f9596d8dd4b26f563` | 0 | — |
| 22 | `after-arrowdown-3740` | `2026-11-28T06:40:49.426Z` | 5706 | 256×240 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | `d9f6e3dc7e5dfdffa6465644c1fe91c647d6876eab9db23f9596d8dd4b26f563` | 0 | — |
| 23 | `after-arrowdown-3910` | `2026-11-28T06:40:49.677Z` | 5957 | 256×240 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | `d9f6e3dc7e5dfdffa6465644c1fe91c647d6876eab9db23f9596d8dd4b26f563` | 0 | — |
| 24 | `arrowup-down-4080` | `2026-11-28T06:40:49.937Z` | 6217 | 256×240 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | `d9f6e3dc7e5dfdffa6465644c1fe91c647d6876eab9db23f9596d8dd4b26f563` | 0 | — |
| 25 | `arrowup-held-4250` | `2026-11-28T06:40:50.177Z` | 6457 | 256×240 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | `d9f6e3dc7e5dfdffa6465644c1fe91c647d6876eab9db23f9596d8dd4b26f563` | 0 | — |
| 26 | `arrowup-held-4420` | `2026-11-28T06:40:50.433Z` | 6713 | 256×240 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | `d9f6e3dc7e5dfdffa6465644c1fe91c647d6876eab9db23f9596d8dd4b26f563` | 0 | — |
| 27 | `arrowup-up-4590` | `2026-11-28T06:40:50.685Z` | 6965 | 256×240 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | `d9f6e3dc7e5dfdffa6465644c1fe91c647d6876eab9db23f9596d8dd4b26f563` | 0 | — |
| 28 | `after-arrowup-4760` | `2026-11-28T06:40:50.928Z` | 7208 | 256×240 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | `d9f6e3dc7e5dfdffa6465644c1fe91c647d6876eab9db23f9596d8dd4b26f563` | 0 | — |
| 29 | `after-arrowup-4930` | `2026-11-28T06:40:51.181Z` | 7461 | 256×240 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | `d9f6e3dc7e5dfdffa6465644c1fe91c647d6876eab9db23f9596d8dd4b26f563` | 0 | — |
| 30 | `play-idle-5100` | `2026-11-28T06:40:51.432Z` | 7712 | 256×240 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | `d9f6e3dc7e5dfdffa6465644c1fe91c647d6876eab9db23f9596d8dd4b26f563` | 0 | — |
| 31 | `play-idle-5270` | `2026-11-28T06:40:51.684Z` | 7964 | 256×240 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | `d9f6e3dc7e5dfdffa6465644c1fe91c647d6876eab9db23f9596d8dd4b26f563` | 0 | — |
| 32 | `play-idle-5440` | `2026-11-28T06:40:51.934Z` | 8214 | 256×240 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | `d9f6e3dc7e5dfdffa6465644c1fe91c647d6876eab9db23f9596d8dd4b26f563` | 0 | — |

Non-zero raw-canvas transitions:

| From → To | Input window | Changed px | Fraction | BBox (x0,y0,x1,y1) |
|---|---|---:|---:|---|
| `title-idle-340` → `enter-down-510` | True | 12168 | 0.198047 | [8, 8, 248, 232] |
| `after-enter-1360` → `x-down-1530` | True | 88 | 0.001432 | [124, 117, 158, 138] |
| `x-down-1530` → `x-held-1700` | False | 88 | 0.001432 | [150, 130, 188, 153] |
| `x-held-1700` → `x-held-1870` | False | 88 | 0.001432 | [180, 145, 218, 168] |
| `x-held-1870` → `x-held-2040` | False | 113 | 0.001839 | [112, 16, 248, 184] |
| `arrowdown-held-3060` → `arrowdown-held-3230` | False | 80 | 0.001302 | [124, 117, 248, 184] |

### Session 2 — frames

Every row: element-screenshot PNG and raw intrinsic-canvas PNG captured back-to-back, with exact SHA-256 of each; `Δpx` is the exact-RGB change from the previous raw canvas frame (of 61,440 pixels). Full machine-readable timestamps and diffs: `tests/e2e-nes-real/artifacts/sessions.json` and `analysis.json`.

| # | Label | Captured (UTC) | t (ms) | Canvas px | Colours exact / down4 | Raw canvas SHA-256 | Element PNG SHA-256 | Δpx | Δ bbox |
|---:|---|---|---:|---|---:|---|---|---:|---|
| 0 | `title-idle-000` | `2026-11-28T06:40:52.326Z` | 178 | 256×240 | 4 / 4 | `c8b9aac67c777407c998fc719dc810806fe69c1faf440b6ebc68fdc1e116d50a` | `73bd9ad0c4de2251150e2b4ecc08dc7585380ae35213ff34298a25edb5ee00f7` | 0 | — |
| 1 | `title-idle-170` | `2026-11-28T06:40:52.583Z` | 435 | 256×240 | 4 / 4 | `c8b9aac67c777407c998fc719dc810806fe69c1faf440b6ebc68fdc1e116d50a` | `73bd9ad0c4de2251150e2b4ecc08dc7585380ae35213ff34298a25edb5ee00f7` | 0 | — |
| 2 | `title-idle-340` | `2026-11-28T06:40:52.829Z` | 681 | 256×240 | 4 / 4 | `c8b9aac67c777407c998fc719dc810806fe69c1faf440b6ebc68fdc1e116d50a` | `73bd9ad0c4de2251150e2b4ecc08dc7585380ae35213ff34298a25edb5ee00f7` | 0 | — |
| 3 | `enter-down-510` | `2026-11-28T06:40:53.084Z` | 936 | 256×240 | 6 / 5 | `ed6a1a75c516a08ecf5713abef7b9fdce0669402e5de51e5226b360e8337911c` | `a234f8e753dc9e4caec29fd6f5800cfc7c85d083784d10b8b1012456e273e61f` | 12168 | 8,8,248,232 |
| 4 | `enter-held-680` | `2026-11-28T06:40:53.335Z` | 1187 | 256×240 | 6 / 5 | `ed6a1a75c516a08ecf5713abef7b9fdce0669402e5de51e5226b360e8337911c` | `a234f8e753dc9e4caec29fd6f5800cfc7c85d083784d10b8b1012456e273e61f` | 0 | — |
| 5 | `enter-held-850` | `2026-11-28T06:40:53.583Z` | 1435 | 256×240 | 6 / 5 | `ed6a1a75c516a08ecf5713abef7b9fdce0669402e5de51e5226b360e8337911c` | `a234f8e753dc9e4caec29fd6f5800cfc7c85d083784d10b8b1012456e273e61f` | 0 | — |
| 6 | `enter-up-1020` | `2026-11-28T06:40:53.831Z` | 1683 | 256×240 | 6 / 5 | `ed6a1a75c516a08ecf5713abef7b9fdce0669402e5de51e5226b360e8337911c` | `a234f8e753dc9e4caec29fd6f5800cfc7c85d083784d10b8b1012456e273e61f` | 0 | — |
| 7 | `after-enter-1190` | `2026-11-28T06:40:54.076Z` | 1928 | 256×240 | 6 / 5 | `ed6a1a75c516a08ecf5713abef7b9fdce0669402e5de51e5226b360e8337911c` | `a234f8e753dc9e4caec29fd6f5800cfc7c85d083784d10b8b1012456e273e61f` | 0 | — |
| 8 | `after-enter-1360` | `2026-11-28T06:40:54.328Z` | 2180 | 256×240 | 6 / 5 | `ed6a1a75c516a08ecf5713abef7b9fdce0669402e5de51e5226b360e8337911c` | `a234f8e753dc9e4caec29fd6f5800cfc7c85d083784d10b8b1012456e273e61f` | 0 | — |
| 9 | `x-down-1530` | `2026-11-28T06:40:54.579Z` | 2431 | 256×240 | 6 / 4 | `2986d037fcbc6bb3269468010293add18777f47f4a62ca3f6ef8e6224caabb1d` | `c2c84f892035462c4215646f31ea51a89613842d03865cd47c04a46b7ba5aa32` | 88 | 124,117,160,139 |
| 10 | `x-held-1700` | `2026-11-28T06:40:54.829Z` | 2681 | 256×240 | 6 / 6 | `b4efd6c3abf546adf36cae4014f921bfd6c4f137db3b5cb433ecb05f58fea70e` | `50a7c830b00997580d072e1b74fb30152573e5ab0bc1448670d29f030de8003a` | 88 | 152,131,190,154 |
| 11 | `x-held-1870` | `2026-11-28T06:40:55.076Z` | 2928 | 256×240 | 6 / 5 | `5503d73905d833804d987fa180d1d4baece9899f83581c4631980198c1924e8d` | `937d70fb083ed8a3c146deb3dfd9525321bf88f0b255198c10f99eab00081a20` | 88 | 182,146,220,169 |
| 12 | `x-held-2040` | `2026-11-28T06:40:55.326Z` | 3178 | 256×240 | 6 / 4 | `4d5e9832ff56f867e1da1f9b37f7f225169be0319cdddf707d871e631c683625` | `c58eed5cc3758696f4ef389db67c37a601b8858ec6e031a272d65e594400b887` | 113 | 112,16,248,184 |
| 13 | `x-up-2210` | `2026-11-28T06:40:55.583Z` | 3435 | 256×240 | 6 / 4 | `4d5e9832ff56f867e1da1f9b37f7f225169be0319cdddf707d871e631c683625` | `c58eed5cc3758696f4ef389db67c37a601b8858ec6e031a272d65e594400b887` | 0 | — |
| 14 | `after-x-2380` | `2026-11-28T06:40:55.833Z` | 3685 | 256×240 | 6 / 4 | `4d5e9832ff56f867e1da1f9b37f7f225169be0319cdddf707d871e631c683625` | `c58eed5cc3758696f4ef389db67c37a601b8858ec6e031a272d65e594400b887` | 0 | — |
| 15 | `after-x-2550` | `2026-11-28T06:40:56.083Z` | 3935 | 256×240 | 6 / 4 | `4d5e9832ff56f867e1da1f9b37f7f225169be0319cdddf707d871e631c683625` | `c58eed5cc3758696f4ef389db67c37a601b8858ec6e031a272d65e594400b887` | 0 | — |
| 16 | `after-x-2720` | `2026-11-28T06:40:56.334Z` | 4186 | 256×240 | 6 / 4 | `4d5e9832ff56f867e1da1f9b37f7f225169be0319cdddf707d871e631c683625` | `c58eed5cc3758696f4ef389db67c37a601b8858ec6e031a272d65e594400b887` | 0 | — |
| 17 | `arrowdown-down-2890` | `2026-11-28T06:40:56.585Z` | 4437 | 256×240 | 6 / 4 | `4d5e9832ff56f867e1da1f9b37f7f225169be0319cdddf707d871e631c683625` | `c58eed5cc3758696f4ef389db67c37a601b8858ec6e031a272d65e594400b887` | 0 | — |
| 18 | `arrowdown-held-3060` | `2026-11-28T06:40:56.834Z` | 4686 | 256×240 | 6 / 4 | `4d5e9832ff56f867e1da1f9b37f7f225169be0319cdddf707d871e631c683625` | `c58eed5cc3758696f4ef389db67c37a601b8858ec6e031a272d65e594400b887` | 0 | — |
| 19 | `arrowdown-held-3230` | `2026-11-28T06:40:57.083Z` | 4935 | 256×240 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | `d9f6e3dc7e5dfdffa6465644c1fe91c647d6876eab9db23f9596d8dd4b26f563` | 80 | 124,117,248,184 |
| 20 | `arrowdown-held-3400` | `2026-11-28T06:40:57.328Z` | 5180 | 256×240 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | `d9f6e3dc7e5dfdffa6465644c1fe91c647d6876eab9db23f9596d8dd4b26f563` | 0 | — |
| 21 | `arrowdown-up-3570` | `2026-11-28T06:40:57.587Z` | 5439 | 256×240 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | `d9f6e3dc7e5dfdffa6465644c1fe91c647d6876eab9db23f9596d8dd4b26f563` | 0 | — |
| 22 | `after-arrowdown-3740` | `2026-11-28T06:40:57.843Z` | 5695 | 256×240 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | `d9f6e3dc7e5dfdffa6465644c1fe91c647d6876eab9db23f9596d8dd4b26f563` | 0 | — |
| 23 | `after-arrowdown-3910` | `2026-11-28T06:40:58.103Z` | 5955 | 256×240 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | `d9f6e3dc7e5dfdffa6465644c1fe91c647d6876eab9db23f9596d8dd4b26f563` | 0 | — |
| 24 | `arrowup-down-4080` | `2026-11-28T06:40:58.350Z` | 6202 | 256×240 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | `d9f6e3dc7e5dfdffa6465644c1fe91c647d6876eab9db23f9596d8dd4b26f563` | 0 | — |
| 25 | `arrowup-held-4250` | `2026-11-28T06:40:58.594Z` | 6446 | 256×240 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | `d9f6e3dc7e5dfdffa6465644c1fe91c647d6876eab9db23f9596d8dd4b26f563` | 0 | — |
| 26 | `arrowup-held-4420` | `2026-11-28T06:40:58.850Z` | 6702 | 256×240 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | `d9f6e3dc7e5dfdffa6465644c1fe91c647d6876eab9db23f9596d8dd4b26f563` | 0 | — |
| 27 | `arrowup-up-4590` | `2026-11-28T06:40:59.098Z` | 6950 | 256×240 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | `d9f6e3dc7e5dfdffa6465644c1fe91c647d6876eab9db23f9596d8dd4b26f563` | 0 | — |
| 28 | `after-arrowup-4760` | `2026-11-28T06:40:59.352Z` | 7204 | 256×240 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | `d9f6e3dc7e5dfdffa6465644c1fe91c647d6876eab9db23f9596d8dd4b26f563` | 0 | — |
| 29 | `after-arrowup-4930` | `2026-11-28T06:40:59.601Z` | 7453 | 256×240 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | `d9f6e3dc7e5dfdffa6465644c1fe91c647d6876eab9db23f9596d8dd4b26f563` | 0 | — |
| 30 | `play-idle-5100` | `2026-11-28T06:40:59.846Z` | 7698 | 256×240 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | `d9f6e3dc7e5dfdffa6465644c1fe91c647d6876eab9db23f9596d8dd4b26f563` | 0 | — |
| 31 | `play-idle-5270` | `2026-11-28T06:41:00.096Z` | 7948 | 256×240 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | `d9f6e3dc7e5dfdffa6465644c1fe91c647d6876eab9db23f9596d8dd4b26f563` | 0 | — |
| 32 | `play-idle-5440` | `2026-11-28T06:41:00.350Z` | 8202 | 256×240 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | `d9f6e3dc7e5dfdffa6465644c1fe91c647d6876eab9db23f9596d8dd4b26f563` | 0 | — |

Non-zero raw-canvas transitions:

| From → To | Input window | Changed px | Fraction | BBox (x0,y0,x1,y1) |
|---|---|---:|---:|---|
| `title-idle-340` → `enter-down-510` | True | 12168 | 0.198047 | [8, 8, 248, 232] |
| `after-enter-1360` → `x-down-1530` | True | 88 | 0.001432 | [124, 117, 160, 139] |
| `x-down-1530` → `x-held-1700` | False | 88 | 0.001432 | [152, 131, 190, 154] |
| `x-held-1700` → `x-held-1870` | False | 88 | 0.001432 | [182, 146, 220, 169] |
| `x-held-1870` → `x-held-2040` | False | 113 | 0.001839 | [112, 16, 248, 184] |
| `arrowdown-held-3060` → `arrowdown-held-3230` | False | 80 | 0.001302 | [124, 117, 248, 184] |

## 5. What the frames actually show (honest visual reading)

- Session 1 and session 2 start on the genuine 4-colour NES title screen `8-BIT TABLE TENNIS / PUSH START` (`examples/nes/evidence-real/session-{1,2}/raw-canvas/00-title-idle-000.png`). The first three frames in each session are byte-identical: this is a static title, not a synthetic cycling palette.
- Holding `Enter` (START) for ~510 ms changes the screen in both sessions to an unmistakable in-game scoreboard: `PLAYER 1 ... PLAYER`, `00 00`, top and bottom pink court borders and a white ball at centre. The raw canvas goes from 4 to 6 exact colours; 12,168 of 61,440 pixels change in one step; diff bbox `[8, 8, 248, 232]`. (`.../03-enter-down-510.png` in each session.)
- Holding `x` (A) launches/moves the ball: the ball leaves centre and travels rightward across successive 170 ms frames, with localised 88-pixel diffs (bbox e.g. `[150, 130, 188, 153]`). This is a game-object motion, not a whole-screen colour swap. (`.../09-x-down-1530.png` through `.../12-x-held-2040.png`.)
- Holding `ArrowDown` is followed by a score change to `01 00` and the ball reset to centre (`.../19-arrowdown-held-3230.png`). Holding `ArrowUp` produced no new frame in this capture window; that specific paddle movement is **not** claimed as proven by these frames.
- The pictures are NES gameplay content (score digits, court borders, ball), not one solid fill, not a blank/2-colour frame, not a halted palette cycle and not browser chrome. The raw canvas PNGs are 256×240 intrinsic pixels with no CSS border or page background.

## 6. Honesty notes and limits

- The first harness attempt used instantaneous `keyboard.press()` and produced 33 static title frames per session (all digests equal). It is preserved in `tests/e2e-nes-real/artifacts/instantaneous-press-run/` and is reported as a negative/inconclusive attempt, not hidden. `tests/e2e-nes-real/diagnose.js` then proved that even the instantaneous events did reach jsnes (`buttonDown`/`buttonUp` for buttons 3, 0, 5) but were too short to be sampled by a NES frame; held presses fixed it.
- Sampling is at fixed 170 ms intervals; NES emulation runs independently, so the exact intermediate ball position differs slightly between sessions (compare session 1 and 2 `x-held` digests). Both sessions still show the same title→gameplay transition, ball motion and score change, and both converge on the same final frame digest `4d5e9832ff56f867e1da1f9b37f7f225169be0319cdddf707d871e631c683625` / `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134`.
- Idle gameplay frames can be byte-identical (the ball waits at centre before serve and after a point); zero-diff transitions are not by themselves evidence of anything. The PASS rests on the visible title→gameplay transition and ball/score changes following held input.

## 7. Verdict scope

**PASS (earned) means only:** host-local, shipped `player.html` + committed `jsnes.min.js` + real pinned mike42 game, input-correlated recognisable in-game frame change in two fresh browser sessions.

This is **NOT** a Kiri `gamecompose up` product-path PASS: Kiri POST /containers/create is wedged and no container/daemon action was authorised or performed. It is **NOT** config B local-source proof, **NOT** any Linux/Windows/SteamOS host proof, **NOT** PS3, and **NOT** gamepad/audio/save proof. NES/SNES overall playability stays UNKNOWN unless a report actually meets the bar above; this report meets only the narrow host-local bar stated here.

No Kiri/container/daemon action, no push and no merge were performed. Only the new owned files under `examples/nes/REAL-GAME-PLAYABILITY.md`, `examples/nes/evidence-real/**` and `tests/e2e-nes-real/**` were added.

## 8. Artifact index

- `examples/nes/evidence-real/table_tennis_v1.0.nes` — the fetched real ROM
- `examples/nes/evidence-real/rom-identity.json` — fetch and hash verification
- `examples/nes/evidence-real/session-1/**`, `session-2/**` — canvas-element PNGs and raw 256×240 canvas PNGs for both sessions
- `examples/nes/evidence-real/diagnostic/**` — held-key diagnostic screenshots and JSON
- `tests/e2e-nes-real/fetch-rom.py`, `run.js`, `analyze.py`, `diagnose.js`, `make-report.py` — owned harness
- `tests/e2e-nes-real/artifacts/http-verification.json`, `server.log`, `sessions.json`, `analysis.json` — full telemetry
- `tests/e2e-nes-real/artifacts/instantaneous-press-run/**` — preserved negative attempt
