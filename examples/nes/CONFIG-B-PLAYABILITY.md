# CONFIG B — local project-relative sources: host-local playability evidence (Item 159)

**Verdict: PASS, within the narrow scope stated in §9.** A new config-B manifest (§2) that declares
`source.path` — not `url` — for **both** the emulator core and the real game was validated locally
(paths, SHA-256, byte sizes) **before** any server started. The shipped, unmodified player was then
served from a temp copy of `serve.py` (only the port literal changed) and driven in two fresh
Playwright browser contexts with real **held** keyboard input. Both sessions produced recognisable,
input-correlated, canvas-only in-game frame changes. Seven explicit gates (§8) all passed.

- Base: `1afd5dad11827fdb60ba981ee92c57b081f5c6b5` (existing `main` tip). Only new owned files were added; no existing file was modified.
- Run window: `2026-11-28T07:05:08.907Z` → `2026-11-28T07:05:27.393Z` (UTC). Host: **macOS, localhost only**. Real installed Playwright at `/Users/mac/.local/lib/node_modules/playwright`, Chromium `156.0.8078.4`, headless. Local ephemeral port `57811`.
- Harness: `tests/e2e-nes-configb/validate-manifest.py`, `run.js`, `analyze.py` and their artifacts.
- **No network download, no URL source, no Kiri/container/daemon action, no push and no merge.** The real ROM was re-hashed from the bytes already committed in this repository.
- No secrets, signed URLs, query-string tokens or absolute temp paths appear in any committed file; temp paths are written as `<temp>` and repo paths as `<repo>`.

## 1. Real game re-hashed from disk

`examples/nes/evidence-real/table_tennis_v1.0.nes` (the committed mike42 8bit-table-tennis v1.0 homebrew) was independently re-hashed with `hashlib.sha256` over the full on-disk bytes:

| Field | Value |
|---|---|
| Bytes | `40976` (manifest pin `40976`, match) |
| SHA-256 | `05122457672f95fcf2ee518c3f37e506617725c2d031100b1b1c8b7785068ea3` (manifest pin identical, match) |
| Matches known real game | `true` |

The synthetic palette-probe `examples/nes/green.nes` (`ee1977…`, 24,592 bytes) was **not** used, served or cited. Telemetry: `tests/e2e-nes-configb/artifacts/manifest-validation.json` (`romRehash`).

## 2. The config-B manifest

New file `examples/nes/evidence-configb/config-b.manifest.yml` (SHA-256 `35c4e789640516e75caea579eb3b0676bb390af422b29f1cd2ce1df432a52263`, 1,933 bytes). It is the config-B counterpart of `examples/nes/gamecomposer.yml`: the two `source` blocks are the only substantive change (`url`/`maxBytes` → `path`/`bytes`). `source.path` is resolved **relative to the manifest's own directory** (`examples/nes/evidence-configb/`).

| Role | Declared `source.path` | Resolves to (repo-relative) | Pinned bytes | Pinned SHA-256 |
|---|---|---|---:|---|
| emulator | `../image/jsnes.min.js` | `examples/nes/image/jsnes.min.js` | `125207` | `574f7181c68a3e26fd60744a09e9a7b671d1bc5a6a19f191d7362f10cd76578e` |
| game | `../evidence-real/table_tennis_v1.0.nes` | `examples/nes/evidence-real/table_tennis_v1.0.nes` | `40976` | `05122457672f95fcf2ee518c3f37e506617725c2d031100b1b1c8b7785068ea3` |

Neither source block contains a `url` key. Other manifest fields describe the (unrun) Kiri product path and are not exercised here.

## 3. Pre-serve local validation (gate G1)

`validate-manifest.py` parsed the manifest with PyYAML, resolved each `source.path` relative to the manifest directory, and for each file checked: inside repo, exists as a regular file, exact byte count, exact SHA-256, and identity with the expected committed blob. It also re-hashed the ROM independently. Result: `passed: true`, `verdict: PASS`, both sources `valid: true`, both `hasUrlSource: false`. `run.js` then **re-checked every pin on disk** and refused to serve if anything had changed after validation. No HTTP request left the host.

## 4. Server: unmodified `serve.py`, only the port literal changed

`serve.py` was copied to a temp dir outside the repo; the only text change was `("0.0.0.0",8080)` → `("0.0.0.0",57811)`. All four assets were exposed as symlinks to the committed blobs, so served bytes are byte-identical. `player.html` was **not edited** — the committed `jsnes.min.js` already attaches its own `document` keydown/keyup listeners.

```diff
--- <repo>/examples/nes/image/serve.py
+++ <temp>/serve.py
@@ -49,4 +49,4 @@
         self.end_headers()
         self.wfile.write(data)

-ThreadingHTTPServer(("0.0.0.0",8080),Player).serve_forever()
+ThreadingHTTPServer(("0.0.0.0",57811),Player).serve_forever()
```

| Object | Bytes | SHA-256 |
|---|---:|---|
| committed `serve.py` (unmodified) | 1997 | `6f96b09713208e747e31bddd1021469800cb2e1b03907ba76946c5e0eb9414d1` |
| temp `serve.py` copy (port only) | 1997 | `5adfcf59043aa6925cc4c54d6182f3adbe0dce74ada6183fe4546ffb8b4078a6` |
| committed blob for `/` | 3544 | `757dd3e2d16ea03fff7e31a71dacd11dbcbcddbfce5108997e9b72abe543ee97` |
| committed blob for `/rom` | 40976 | `05122457672f95fcf2ee518c3f37e506617725c2d031100b1b1c8b7785068ea3` |
| committed blob for `/jsnes.js` | 125207 | `574f7181c68a3e26fd60744a09e9a7b671d1bc5a6a19f191d7362f10cd76578e` |
| committed blob for `/license` | 10758 | `530136cec696ac1fcdeb792a77472cb273f9f814ad0ed795dccdc95db7423e0a` |

Every GET was probed directly; status, body byte count and body SHA-256 were recorded:

| GET | Status | Body bytes | Response SHA-256 | Matches committed blob | Matches manifest pin |
|---|---:|---:|---|---|---|
| `/` | 200 | 3544 | `757dd3e2d16ea03fff7e31a71dacd11dbcbcddbfce5108997e9b72abe543ee97` | true | n/a |
| `/rom` | 200 | 40976 | `05122457672f95fcf2ee518c3f37e506617725c2d031100b1b1c8b7785068ea3` | true | true |
| `/jsnes.js` | 200 | 125207 | `574f7181c68a3e26fd60744a09e9a7b671d1bc5a6a19f191d7362f10cd76578e` | true | true |
| `/license` | 200 | 10758 | `530136cec696ac1fcdeb792a77472cb273f9f814ad0ed795dccdc95db7423e0a` | true | n/a |

The sanitized server log contains only HTTP 200 lines; no 4xx/5xx. Raw telemetry: `tests/e2e-nes-configb/artifacts/http-verification.json`, `server.log`.

## 5. Real held keyboard input and jsnes mapping

The default key map was extracted from the committed emulator (no file edited): `const ht={88:[1,o.BUTTON_A,"X"],…,13:[1,o.BUTTON_START,"Enter"],38:[1,o.BUTTON_UP,"Up"],40:[1,o.BUTTON_DOWN,"Down"],…}`; snippet `document.addEventListener("keydown",this.keyboard.handleKeyDown)` confirms jsnes attaches its own listeners. Passive wrappers on `jsnes.Controller.prototype.buttonDown/buttonUp` recorded which NES button each real DOM event became.

| Real key | keyCode | jsnes button | Button constant | Hold start (S1, UTC) | Hold end (S1, UTC) | Held (S1) | Held (S2) |
|---|---:|---|---|---|---|---:|---:|
| `Enter` | 13 | player 1 BUTTON_START | `BUTTON_START = 3` | `2026-11-28T07:05:10.872Z` | `2026-11-28T07:05:11.634Z` | 762 ms | 764 ms |
| `x` | 88 | player 1 BUTTON_A | `BUTTON_A = 0` | `2026-11-28T07:05:12.455Z` | `2026-11-28T07:05:13.528Z` | 1073 ms | 987 ms |
| `ArrowDown` | 40 | player 1 BUTTON_DOWN | `BUTTON_DOWN = 5` | `2026-11-28T07:05:14.607Z` | `2026-11-28T07:05:15.670Z` | 1063 ms | 1009 ms |
| `ArrowUp` | 38 | player 1 BUTTON_UP | `BUTTON_UP = 4` | `2026-11-28T07:05:16.470Z` | `2026-11-28T07:05:17.276Z` | 806 ms | 743 ms |

Both sessions observed 8 DOM key events (keydown+keyup for all four keys) and 8 matching jsnes controller calls (`buttonDown`/`buttonUp` for buttons 3, 0, 5, 4). Instantaneous `keyboard.press()` is known from the earlier config-A diagnostic to be too short for a ~16 ms NES frame; this run used held presses from the outset, as a real player does. Timestamps and millisecond holds are in `sessions.json` (`holdEvents`) and `analysis.json` (`holdDurations`).

## 6. Two fresh browser sessions

Each session used `browser.newContext()` with no `storageState`, no cookies and no carried storage; a new page; the shipped `#start` ("Play") button; and a wait for `#screen canvas` with `width > 0` plus `#status` containing `Playing`. Both captured 33 canvas-only frames at fixed 170 ms steps.

| Session | Opened (UTC) | Playing (UTC) | Closed (UTC) | Status | Canvas intrinsic / CSS | page err | console err | HTTP ≥400 | failed req | crashes |
|---:|---|---|---|---|---|---:|---:|---:|---:|---:|
| 1 | `2026-11-28T07:05:09.562Z` | `2026-11-28T07:05:10.099Z` | `2026-11-28T07:05:18.907Z` | Playing · connect a controller or use the keyboard | 256×240 / 480×450 | 0 | 0 | 0 | 0 | 0 |
| 2 | `2026-11-28T07:05:18.967Z` | `2026-11-28T07:05:19.064Z` | `2026-11-28T07:05:27.361Z` | Playing · connect a controller or use the keyboard | 256×240 / 480×450 | 0 | 0 | 0 | 0 | 0 |

| Session | Exact colours min→max | 4px-downsample min→max | All frames one fill | Identical title frames | Distinct raw canvas digests | DOM key events | jsnes controller calls | Non-zero diffs / 32 | Input-window diffs with changes |
|---:|---|---|---|---|---:|---:|---:|---:|---:|
| 1 | 4→6 | 4→5 | false | true | 7 | 8 | 8 | 6 / 32 | 2 |
| 2 | 4→6 | 4→6 | false | true | 8 | 8 | 8 | 7 / 32 | 3 |

No viewport screenshots were used as proof: the raw PNGs come from `canvas.toDataURL('image/png')` at the intrinsic 256×240 resolution, with no CSS border or page chrome. Canvas-element screenshots were captured alongside and both SHA sets match `sessions.json` in all 66 frames.

## 7. Frame evidence

### Session 1 — selected raw canvas frames

Every listed SHA is the exact SHA-256 of the raw intrinsic canvas PNG; `Δpx` is the exact-RGB change from the previous frame (of 61,440 pixels). Full 33-frame tables for both sessions are in `analysis.json`.

| # | Label | Captured (UTC) | t (ms) | Colours exact / down4 | Raw canvas SHA-256 | Δpx | Δ bbox |
|---:|---|---|---:|---|---|---:|---|
| 0 | `title-idle-000` | `2026-11-28T07:05:10.275Z` | 176 | 4 / 4 | `c8b9aac67c777407c998fc719dc810806fe69c1faf440b6ebc68fdc1e116d50a` | 0 | — |
| 2 | `title-idle-340` | `2026-11-28T07:05:10.792Z` | 693 | 4 / 4 | `c8b9aac67c777407c998fc719dc810806fe69c1faf440b6ebc68fdc1e116d50a` | 0 | — |
| 3 | `enter-down-510` | `2026-11-28T07:05:11.045Z` | 946 | 6 / 5 | `ed6a1a75c516a08ecf5713abef7b9fdce0669402e5de51e5226b360e8337911c` | 12168 | [8,8,248,232] |
| 9 | `x-down-1530` | `2026-11-28T07:05:12.629Z` | 2530 | 6 / 4 | `218a6b37b11b4fb4632994377c4256b1e5704b7d9d50ae3e6463458a7d4496d5` | 88 | [124,117,162,140] |
| 10 | `x-held-1700` | `2026-11-28T07:05:12.893Z` | 2794 | 6 / 4 | `d1c7e81158dfa080bbfeebe95952bda0b6df95c2cf5166b77b5bab397e9e64fe` | 88 | [154,132,194,156] |
| 11 | `x-held-1870` | `2026-11-28T07:05:13.164Z` | 3065 | 6 / 4 | `b798b492db5cd31faf00181f7ba5d4dbe2fb3ad6b3dd7012804791d2f7878ed6` | 88 | [186,148,226,172] |
| 12 | `x-held-2040` | `2026-11-28T07:05:13.425Z` | 3326 | 6 / 4 | `4d5e9832ff56f867e1da1f9b37f7f225169be0319cdddf707d871e631c683625` | 113 | [112,16,248,184] |
| 18 | `arrowdown-held-3060` | `2026-11-28T07:05:15.044Z` | 4945 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | 80 | [124,117,248,184] |
| 32 | `play-idle-5440` | `2026-11-28T07:05:18.802Z` | 8703 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | 0 | — |

### Session 2 — selected raw canvas frames

| # | Label | Captured (UTC) | t (ms) | Colours exact / down4 | Raw canvas SHA-256 | Δpx | Δ bbox |
|---:|---|---|---:|---|---|---:|---|
| 0 | `title-idle-000` | `2026-11-28T07:05:19.242Z` | 178 | 4 / 4 | `c8b9aac67c777407c998fc719dc810806fe69c1faf440b6ebc68fdc1e116d50a` | 0 | — |
| 2 | `title-idle-340` | `2026-11-28T07:05:19.748Z` | 684 | 4 / 4 | `c8b9aac67c777407c998fc719dc810806fe69c1faf440b6ebc68fdc1e116d50a` | 0 | — |
| 3 | `enter-down-510` | `2026-11-28T07:05:20.009Z` | 945 | 6 / 5 | `ed6a1a75c516a08ecf5713abef7b9fdce0669402e5de51e5226b360e8337911c` | 12168 | [8,8,248,232] |
| 9 | `x-down-1530` | `2026-11-28T07:05:21.524Z` | 2460 | 6 / 6 | `1833c9497656224f27f57b29f866fec5b2c6b97e3c9fe30c4da3573f02b40d2c` | 88 | [124,117,158,138] |
| 10 | `x-held-1700` | `2026-11-28T07:05:21.763Z` | 2699 | 6 / 5 | `cde84b26d63837202dec71400f01ae8d21dbad9b0c5e014eec1f5510be1ae2d9` | 88 | [150,130,188,153] |
| 11 | `x-held-1870` | `2026-11-28T07:05:22.016Z` | 2952 | 6 / 4 | `9559304dabef1ba52d168de8cc71588223e534c09fb3f2759331ecaa5b5d48da` | 88 | [180,145,218,168] |
| 12 | `x-held-2040` | `2026-11-28T07:05:22.262Z` | 3198 | 6 / 4 | `1fbbefc5dc6d4fe3c9d4ba9f24cbba940afc4bc061f220b2c6cd0902e407b1b9` | 88 | [210,160,248,183] |
| 19 | `arrowdown-held-3230` | `2026-11-28T07:05:24.015Z` | 4951 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | 80 | [124,117,248,184] |
| 32 | `play-idle-5440` | `2026-11-28T07:05:27.288Z` | 8224 | 6 / 5 | `a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134` | 0 | — |

### Honest visual reading of the canvas pixels

- Both sessions start on the genuine 4-colour title screen `8-BIT TABLE TENNIS / PUSH START` (`raw-canvas/00-title-idle-000.png`). The first three frames in each session are byte-identical: a static title, not a cycling synthetic palette.
- Holding `Enter` (START) changes the screen to an unmistakable in-game scoreboard: `…LAYER 1 … PLAYER`, `00 00`, pink court borders top and bottom, and a white ball at centre. Exact colours go 4 → 6; 12,168 of 61,440 pixels change in one step with bbox `[8,8,248,232]` (area 53,760). This is the required recognisable title → gameplay transition and it is correlated with the START keydown.
- Holding `x` (A) serves/moves the ball: it leaves centre and travels rightward across successive 170 ms frames, with localised 88–113 pixel diffs and moving bboxes. That is game-object motion, not a whole-screen colour swap.
- Holding `ArrowDown` is followed by a score change to `01 00` and the ball reset to centre (`session-1/raw-canvas/18-arrowdown-held-3060.png`, `session-2/raw-canvas/19-arrowdown-held-3230.png`).
- The images are NES gameplay content (score digits, court borders, ball), not a one-colour fill, not a two-colour blank, not a halted palette probe and not browser chrome.

## 8. Explicit gate assessment

`analyze.py` computes these gates mechanically from the artifacts; `gate-assessment.json` records each gate with its evidence.

| Gate | Requirement | Result |
|---|---|---|
| G1 | Config-B manifest sources valid: exist, inside repo, exact sha256 + bytes, no `url`; ROM re-hash matches known real game | **PASS** |
| G2 | `serve.py` temp copy changes only the port literal; committed digests and sanitized temp symlinks byte-identical; no absolute paths | **PASS** |
| G3 | All four GETs 200 with body SHA equal to committed blob and, for `/rom` and `/jsnes.js`, to the manifest pin | **PASS** |
| G4 | Two fresh contexts, canvas `width > 0`, status `Playing` | **PASS** |
| G5 | Zero page errors, console errors, HTTP ≥400, failed requests, crashes in both sessions | **PASS** |
| G6 | Real keydown+keyup for Enter/x/ArrowDown/ArrowUp, matching jsnes `buttonDown`/`buttonUp` (3/0/5/4), each held ≥300 ms | **PASS** |
| G7 | Canvas frames are 256×240, not one/two-colour fills, title identical, ≥2 distinct digests, a ≥1,000-pixel Enter transition with ≥10,000-pixel bbox area, and ≥1 motion diff after X/arrow input | **PASS** |

`verdict: PASS`, `failedGates: []`.

## 9. Verdict scope — what is NOT proved

**PASS (earned) means only:** macOS **host-local**, shipped unmodified `player.html` + committed `jsnes.min.js` + the real pinned mike42 game, with **local project-relative manifest sources**, two fresh browser sessions, real held keyboard input, and recognisable input-correlated canvas-only frame change. This is a narrow config-B host-local playability PASS.

It is **NOT** a Kiri `gamecompose up` product-path PASS (Kiri `POST /containers/create` is externally wedged; no container, daemon or Kiri process was touched, restarted or authorized). It is **NOT** a config-A claim (§2 deliberately uses `source.path`, not URL+SHA; config A keeps its own separate narrow evidence). It is **NOT** proof for Linux, Windows or SteamOS hosts, **NOT** PS3, **NOT** gamepad, audio or save/checkpoint behaviour, and **NOT** overall SNES playability. NES/SNES overall playability remains UNKNOWN unless a report actually meets the bar stated above.

**Honest limits in this run:** sampling is at fixed 170 ms steps while emulation runs independently, so intermediate ball positions differ between sessions (session 2 shows a different `x-held-2040` digest before both converge on the same scoreboard frame). Idle gameplay frames are byte-identical; zero-diff transitions are not proof by themselves. The PASS rests on the title → gameplay transition and ball/score changes following held input. Holding `ArrowUp` produced no new frame in these capture windows, so that specific paddle movement is **not** claimed as proven by these frames. The earlier instantaneous-`keyboard.press()` negative attempt remains preserved at `tests/e2e-nes-real/artifacts/instantaneous-press-run/` and is not counted as proof.

No Kiri/container/daemon action, no network fetch, no push and no merge were performed. Only files under `examples/nes/CONFIG-B-PLAYABILITY.md`, `examples/nes/evidence-configb/**` and `tests/e2e-nes-configb/**` were added.

## 10. Artifact index

- `examples/nes/evidence-configb/config-b.manifest.yml` — the config-B local-source manifest
- `examples/nes/evidence-configb/session-1/**`, `session-2/**` — 33 canvas-element PNGs and 33 raw intrinsic 256×240 canvas PNGs per session
- `tests/e2e-nes-configb/validate-manifest.py` — pre-serve path/hash/size validation (no network)
- `tests/e2e-nes-configb/run.js` — temp `serve.py` patch, GET verification, two fresh Playwright sessions with held keys
- `tests/e2e-nes-configb/analyze.py` — frame stats, diffs and gate assessment
- `tests/e2e-nes-configb/artifacts/manifest-validation.json` — pre-serve validation and ROM re-hash
- `tests/e2e-nes-configb/artifacts/http-verification.json`, `server.log` — sanitized server/GET telemetry
- `tests/e2e-nes-configb/artifacts/sessions.json` — per-session frames, key events, hold events, button calls, errors
- `tests/e2e-nes-configb/artifacts/analysis.json`, `gate-assessment.json` — full frame tables and the seven gates
