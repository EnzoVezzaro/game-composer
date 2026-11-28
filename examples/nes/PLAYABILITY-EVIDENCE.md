# NES playability evidence — host-local config B, local sources (Item 159)

**Verdict: INCONCLUSIVE. No playability PASS was earned.** Real keyboard events reach the
emulator (holding `x` / NES A demonstrably changes emulator behaviour in both sessions), but
the only visible result is a halt of a synthetic solid-colour palette cycle. There is no
recognisable in-game action, and the committed cartridge is not a game — see
`evidence/rom-identity.json`.

- Base commit (unchanged): `9597f0e4d13767ae6ae17311a151912a17947cdf`, branch `EnzoVezzaro/gc2-hy4-player`.
- Run window: 2026-11-28T06:05:32.668Z → 2026-11-28T06:05:39.729Z (UTC). Host: macOS, localhost only.
- Harness: `tests/e2e-nes-game/run.js` (Playwright) + `tests/e2e-nes-game/analyze.py` (Pillow PNG decode).
- Real installed Playwright: `/Users/mac/.local/lib/node_modules/playwright`, Chromium `156.0.8078.4`, headless.

## Server setup — unmodified serve.py, only the port literal changed

`serve.py` was copied to a temporary directory; the *only* text change was the listen port
`8080` → `54514` (a free localhost port). Because the server resolves `player.html` and
`JSNES-LICENSE` relative to `__file__`, those two committed files were exposed in the temp
directory as **symlinks to the repository files** — their served bytes are the committed
blobs, and no repository file was copied, edited or moved. `GAMECOMPOSER_EMULATOR_SOURCE`
pointed at the committed `examples/nes/image/jsnes.min.js`; the ROM argument was the committed
`examples/nes/green.nes`.

```
--- examples/nes/image/serve.py
+++ /var/folders/.../nes-playability-1T7Ym7/serve.py
@@ -49,4 +49,4 @@
-ThreadingHTTPServer(("0.0.0.0",8080),Player).serve_forever()
+ThreadingHTTPServer(("0.0.0.0",54514),Player).serve_forever()
```

| Object | Bytes | SHA-256 |
|---|---:|---|
| `examples/nes/image/serve.py` (committed, unmodified) | 1997 | `6f96b09713208e747e31bddd1021469800cb2e1b03907ba76946c5e0eb9414d1` |
| temp `serve.py` copy (port only) | 1997 | `08e9d06b3981033262691a3432322c91055d7585a6cce32d3511880b3d6c0dd1` |
| `examples/nes/image/player.html` (page) | 3544 | `757dd3e2d16ea03fff7e31a71dacd11dbcbcddbfce5108997e9b72abe543ee97` |
| `examples/nes/image/jsnes.min.js` (emulator) | 125207 | `574f7181c68a3e26fd60744a09e9a7b671d1bc5a6a19f191d7362f10cd76578e` |
| `examples/nes/green.nes` (cartridge) | 24592 | `ee19775092b9b94f4fd9db7d62a755f1d5522bbb2ce2c28e163c0009a4834b33` |
| `examples/nes/image/JSNES-LICENSE` | 10758 | `530136cec696ac1fcdeb792a77472cb273f9f814ad0ed795dccdc95db7423e0a` |

HTTP verification (fresh `http.get`, full body hashed, compared with the committed blob):

| GET | Status | Body bytes | SHA-256 | Digest match |
|---|---:|---:|---|---|
| `/` | 200 | 3544 | `757dd3e2d16ea03fff7e31a71dacd11dbcbcddbfce5108997e9b72abe543ee97` | yes |
| `/rom` | 200 | 24592 | `ee19775092b9b94f4fd9db7d62a755f1d5522bbb2ce2c28e163c0009a4834b33` | yes |
| `/jsnes.js` | 200 | 125207 | `574f7181c68a3e26fd60744a09e9a7b671d1bc5a6a19f191d7362f10cd76578e` | yes |
| `/license` | 200 | 10758 | `530136cec696ac1fcdeb792a77472cb273f9f814ad0ed795dccdc95db7423e0a` | yes |

Raw evidence: `tests/e2e-nes-game/artifacts/http-verification.json`,
`tests/e2e-nes-game/artifacts/server.log` (every request 200; no 4xx/5xx).

## Browser sessions — two fresh contexts, real keyboard input

Each session used a new `browser.newContext()` with **no storageState and no carried storage**,
a new page, the real shipped `#start` ("Play") button click, and a wait for
`#screen canvas` with `width > 0` plus status containing `Playing`. Status in both sessions:
`Playing · connect a controller or use the keyboard`. Canvas intrinsic size `256×240`, CSS
size `480×450`, element screenshots `480×451` (extra CSS chrome row). Twelve canvas-element
screenshots per session at ~180 ms intervals; `t` is ms since `Playing`.

Key sequence: three idle frames → `Enter` (page documents Enter = NES START) → hold `ArrowDown`
(paddle down) → release → hold `x` (page documents X = NES A / serve) → release → idle.
Key presses were real Playwright `keyboard.press/down/up` events, not scripted JS calls into the
emulator.

| Session | Opened (UTC) | Playing (UTC) | page errors | console errors | HTTP ≥400 | failed requests | crashes |
|---|---|---|---:|---:|---:|---:|---:|
| 1 | 06:05:33.266Z | 06:05:33.594Z | 0 | 0 | 0 | 0 | 0 |
| 2 | 06:05:36.642Z | 06:05:36.734Z | 0 | 0 | 0 | 0 | 0 |

Frame digests and timings (full SHA-256 of every PNG is in
`tests/e2e-nes-game/artifacts/sessions.json`; prefix shown here):

| Session | Label | Captured (UTC) | t (ms) | PNG SHA-256 (12) | Dominant RGB of emulated picture | Distinct colours in canvas picture |
|---|---|---|---:|---|---|---:|
| 1 | idle-000 | 06:05:33.597Z | 3 | `7faac18ee43b` | (188, 25, 0) | 1 |
| 1 | idle-180 | 06:05:33.859Z | 265 | `e10607c2cc71` | (43, 244, 3) | 1 |
| 1 | idle-360 | 06:05:34.126Z | 532 | `e10607c2cc71` | (43, 244, 3) | 1 |
| 1 | after-enter-540 | 06:05:34.392Z | 798 | `9b617c31a88a` | (34, 14, 220) | 1 |
| 1 | after-enter-720 | 06:05:34.665Z | 1071 | `18f43d84aa33` | (255, 224, 0) | 1 |
| 1 | arrowdown-held-900 | 06:05:34.931Z | 1337 | `7faac18ee43b` | (188, 25, 0) | 1 |
| 1 | arrowdown-held-1080 | 06:05:35.197Z | 1603 | `e10607c2cc71` | (43, 244, 3) | 1 |
| 1 | arrowdown-released-1260 | 06:05:35.461Z | 1867 | `9b617c31a88a` | (34, 14, 220) | 1 |
| 1 | x-held-1440 | 06:05:35.730Z | 2136 | `9b617c31a88a` | (34, 14, 220) | 1 |
| 1 | x-held-1620 | 06:05:35.993Z | 2399 | `9b617c31a88a` | (34, 14, 220) | 1 |
| 1 | x-released-1800 | 06:05:36.248Z | 2654 | `18f43d84aa33` | (255, 224, 0) | 1 |
| 1 | after-x-1980 | 06:05:36.512Z | 2918 | `18f43d84aa33` | (255, 224, 0) | 1 |
| 2 | idle-000 | 06:05:36.740Z | 6 | `7faac18ee43b` | (188, 25, 0) | 1 |
| 2 | idle-180 | 06:05:37.001Z | 267 | `e10607c2cc71` | (43, 244, 3) | 1 |
| 2 | idle-360 | 06:05:37.268Z | 534 | `e10607c2cc71` | (43, 244, 3) | 1 |
| 2 | after-enter-540 | 06:05:37.538Z | 804 | `9b617c31a88a` | (34, 14, 220) | 1 |
| 2 | after-enter-720 | 06:05:37.802Z | 1068 | `18f43d84aa33` | (255, 224, 0) | 1 |
| 2 | arrowdown-held-900 | 06:05:38.075Z | 1341 | `7faac18ee43b` | (188, 25, 0) | 1 |
| 2 | arrowdown-held-1080 | 06:05:38.336Z | 1602 | `e10607c2cc71` | (43, 244, 3) | 1 |
| 2 | arrowdown-released-1260 | 06:05:38.590Z | 1856 | `9b617c31a88a` | (34, 14, 220) | 1 |
| 2 | x-held-1440 | 06:05:38.848Z | 2114 | `9b617c31a88a` | (34, 14, 220) | 1 |
| 2 | x-held-1620 | 06:05:39.110Z | 2376 | `9b617c31a88a` | (34, 14, 220) | 1 |
| 2 | x-released-1800 | 06:05:39.366Z | 2632 | `9b617c31a88a` | (34, 14, 220) | 1 |
| 2 | after-x-1980 | 06:05:39.630Z | 2896 | `18f43d84aa33` | (255, 224, 0) | 1 |

Pixel analysis (`tests/e2e-nes-game/artifacts/analysis.json`, exact-RGB comparisons):

- Every emulated picture is one solid fill colour. Cropping exactly to the filled canvas
  picture gives **1 distinct colour in all 24/24 frames** (`allFramesSingleCanvasContentColor:
  true` in both sessions). The raw intrinsic canvas reports 2 colours: the fill plus black
  pixels. The full element screenshot has 3 colours: fill, a 15 px CSS black border,
  and the page background — i.e. no sprites, paddle, ball, score or text anywhere.
- Ordinary palette-cycling transitions changed **189,000 of 216,480 screenshot pixels
  (87.306%)**, bounding box `[15, 15, 465, 435]` — the whole picture changing colour at once,
  which is a global palette change, not a local game-object move.
- `ArrowDown` and `Enter` transitions are indistinguishable from the no-input baseline: the
  same full-frame global colour change, never a localised paddle/serve change.
- While `x` (NES A) was **held**, consecutive frames were **byte-identical** (0 changed pixels):
  session 1 `x-held-1440 → x-held-1620` (and `arrowdown-released-1260 → x-held-1440`),
  session 2 `x-held-1440 → x-held-1620` (and `x-held-1620 → x-released-1800`). After release,
  cycling resumed. This is input-correlated, but it is precisely the halted synthetic palette
  behaviour that the task explicitly excludes as evidence of playability.
- Occasional 0-diff transitions also occur with **no input** (e.g. `idle-180 → idle-360` in both
  sessions), confirming that 0-diff alone is not evidence of a positive game action.

## Why the verdict is INCONCLUSIVE, not PASS

1. The shipped page's H1 says "8-Bit Table Tennis", but the committed `green.nes` is
   byte-identical to the output of the committed `examples/nes/make_rom.py` (SHA-256
   `4b15995e2f4a59d2f1df954519e2c4d6881df7cbd721d72adea937c72f43283c`), a synthetic
   mapper-0 "Stop on Green" test cartridge whose entire program cycles a single background
   palette colour and keeps the current colour while NES A is held. See
   `evidence/rom-identity.json`.
2. All 24 captured frames are a single solid fill colour; there is no recognisable in-game
   frame (no paddles, ball, score, sprite or title text).
3. Real input reaches the emulator, but the only correlated visual effect is freezing that
   synthetic palette (`x` held) — explicitly disqualified by the acceptance bar.
4. The bar requires a recognisable in-game frame change that is **not** merely a halted
   synthetic palette, **not** a blank/2-colour frame, and **not** browser chrome. This run
   fails that bar; no PASS is manufactured.

## Verdict scope (explicit)

- A PASS, **if earned**, would mean **only**: "host-local config B, shipped `player.html` +
  committed `green.nes`, input-correlated in-game frame change in two fresh sessions". It was
  **not earned** here.
- This is **NOT** a Kiri `gamecompose up` product-path PASS. The Kiri `POST /containers/create`
  path is currently wedged and no container/daemon action was authorised or performed.
- This is **NOT** config A (URL + SHA) proof, and **NOT** any Linux / Windows / SteamOS host
  proof, **NOT** PS3 proof, and **NOT** gamepad / audio / save proof.
- NES/SNES playability therefore remains **UNKNOWN** unless a future report actually meets the
  bar above.

## Owned artifacts committed with this report

- `examples/nes/PLAYABILITY-EVIDENCE.md` (this file)
- `examples/nes/evidence/session-1/*.png`, `examples/nes/evidence/session-2/*.png` (24 canvas element screenshots)
- `examples/nes/evidence/rom-identity.json`
- `tests/e2e-nes-game/run.js`, `tests/e2e-nes-game/analyze.py`
- `tests/e2e-nes-game/artifacts/http-verification.json`, `sessions.json`, `analysis.json`, `server.log`

No file outside this list was modified. No push, no merge, no Kiri/container/daemon action.
The exact commit SHA is reported in the worker completion message for this task.
