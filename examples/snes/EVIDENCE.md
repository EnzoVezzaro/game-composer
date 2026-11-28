# SNES R1 evidence — Pocket Bugs / EmulatorJS 4.2.3

**Status: INCONCLUSIVE for playability.** Two scoped checks succeeded on a host-local fallback player (recognisable in-game frame after an isolated DPAD_RIGHT press, and core-boundary delivery of DPAD_RIGHT and BUTTON_1 in two clean headed-Chrome sessions). Two scoped checks failed: the real Kiri product path could not start a container, and BUTTON_1 leaves a 2-colour blank canvas. **No playability PASS is claimed.** The real `gamecompose up` path is INCONCLUSIVE with the exact failures recorded below.

## Run identity

- Task: item 159 / R1-SNES, bounded evidence task; worker `gc-snes-hy4-e2e`.
- Date/time: 2026-11-28 04:40–05:11 UTC (all times below are UTC).
- Worktree: `/Users/mac/orca/workspaces/game-composer/gc-snes-hy4-e2e`, branch `EnzoVezzaro/gc-snes-hy4-e2e`, `HEAD=4c9ccff97baf06b46ca88348e397d978f8df390e` (contains the `serve.py` `do_HEAD` and `player.html` `EJS_startOnLoaded=false` fixes).
- Evidence baseline requested: `c99b4ded6a576f52e54f7d8ee850892add1bfb13` (`c99b4de`), where both fixes are present via `4c9ccff`. During this run other agents advanced `main` to `642f7729643f3aac09ba0e8764cb0f55816f0d18`; this worktree was **not** fast-forwarded, so the later Kiri inspect fixes (`fde7d40`, `baddf2b`) are not part of the tested tree.
- Host: macOS 26.6.2 (darwin/arm64), Python 3.14.7, Playwright 1.64.0 (`/Users/mac/.local/lib/node_modules/playwright`) driving **headed** Google Chrome 158.0.8127.38, viewport 1280×900, device scale factor 2.
- Player URL used for fallback: `http://127.0.0.1:5599/`. No container other than the owned `gc-bac27303af6d-snes` was referenced; none was started.

## Pinned assets — verified at 04:40:24

Commands run from the worktree root:

```sh
curl -sS -L --fail --max-time 60 https://cdn.emulatorjs.org/4.2.3/data/loader.js -o /tmp/ejs-loader-4.2.3.js
shasum -a 256 /tmp/ejs-loader-4.2.3.js
curl -sS -L --fail --max-time 120 https://raw.githubusercontent.com/eoinjordan/snes-studio/6582d92d990ab91bed24064a431c757c576b16f4/web/public/roms/pocket-bugs.sfc -o /tmp/pocket-bugs.sfc
shasum -a 256 /tmp/pocket-bugs.sfc
```

| Asset | Bytes | Expected SHA-256 | Observed | Result |
|---|---|---|---|---|
| EmulatorJS 4.2.3 loader | 7594 | `69e0903bf1e2f62ced78895e7e511fa26e11316f7eb734925c35e919ba1287b2` | identical | match |
| Pocket Bugs ROM | 262144 | `f1e3c67382b2de3a4dc25fffe0f026085977b0ab4169d9b5181b93674a69efad` | identical | match |

`gamecompose --file examples/snes/gamecomposer.yml config` at 04:40:28 returned valid normalized JSON with the same pinned URLs and digests.

## Real product path — INCONCLUSIVE (infrastructure)

Exact commands and results:

```text
04:40:29  /tmp/gc-venv/bin/gamecompose --file examples/snes/gamecomposer.yml --no-open up
          Kiri command timed out: inspect --format       (wall 4:00.32, exit 1)

04:49:36  PATH=<tmp-shim> /tmp/gc-venv/bin/gamecompose --file examples/snes/gamecomposer.yml --no-open up
          Kiri command timed out: run --detach           (wall 4:00.90, exit 1)

05:10:47  PATH=<tmp-shim> /tmp/gc-venv/bin/gamecompose --file examples/snes/gamecomposer.yml ps
          snes: absent                                   (exit 0)

05:10:47  PATH=<tmp-shim> /tmp/gc-venv/bin/gamecompose --file examples/snes/gamecomposer.yml logs
          Error response from daemon: No such container: gc-bac27303af6d-snes   (exit 1)

05:10:47  kiri ps --format '{{.Names}} {{.Status}} {{.Ports}}'
          only four other agents' gc-*-nes containers, buildx_buildkit_kiri-build0 (Paused),
          machine-gamecomposer-probe; no gc-bac27303af6d-snes.
```

Diagnosis (read-only; no daemon restart, no other bot's container touched): `kiri ps`, `kiri version`, `GET /_ping`, `GET /containers/json`, `GET /containers/<existing>/json` and `GET /images/json` returned immediately, but `POST /containers/create` hung for 6 s, 12 s, 15 s and 60 s probes for several images and unique names. `kiri inspect --format json <missing>` hung while `kiri container inspect --format json <missing>` returned 404 in 0.03 s; the first `up` timeout was bypassed with a temporary PATH shim in `/tmp` that routes only that one call through `container inspect` (no product source was edited, and the shim was discontinued after the second timeout). A 2-second `sample` of the Kiri daemon (pid 14729) showed all `kiri-api` threads blocked on a VmLink mutex while thread `30800843` waited for a VM reply. Two other agents' `buildx build` processes were also stalled, so this was shared-infrastructure contention, not a Game Composer code fault. Per coordinator decision, no further retry or Kiri restart was attempted.

## Host-local fallback player — scoped result

Because Kiri could not create a container, the browser checks ran against an **unmodified copy** of the shipped server and page on the host (only the listen port was changed from 8080, which was occupied, to 5599):

```text
FB=<temp-dir>
cp examples/snes/image/serve.py "$FB/serve.py"
cp examples/snes/image/player.html "$FB/player.html"
sed -i '' 's/("0.0.0.0", 8080)/("127.0.0.1", 5599)/' "$FB/serve.py"
GAMECOMPOSER_EMULATOR_SOURCE=/tmp/ejs-loader-4.2.3.js python3 "$FB/serve.py" /tmp/pocket-bugs.sfc
```

- Copied server SHA-256 `d3deb079a9d07f069f5167ae39263ea8ae214f59898ebaf077164b1fffb107f2`; copied page SHA-256 `2d8c587295b5776804232606e5e1b802eba23af5f575a05bdd77ffbbdc22a556`. Both are byte-for-byte the repository files apart from the port literal in `serve.py`.
- HTTP probes at 04:59:12: `GET /` 200 (1505 B HTML), `GET /emulator.js` 200 (7594 B, digest `69e0903…` matches), `GET /rom` 200 (262144 B, digest `f1e3c673…` matches), `HEAD /rom` 200 with `Content-Length: 262144`, `GET /missing` 404. This confirms the committed `do_HEAD` fix works in the shipped server.

**This is a fallback, not a Kiri PASS and not a product launch verification.**

## Browser sessions — two fresh contexts / browsers

Session 1: browser launched 05:09:44.931, finished 05:10:08.581 (24.884 s). Session 2: launched 05:10:10.442, finished 05:10:33.760 (23.825 s). Each used a new `chromium.launch({channel:'chrome', headless:false})` and a new browser context; no storage was carried over. Timestamps, raw input logs and all response/error events are in `evidence/run-2026-11-28/session-{1,2}/session.json` and `input-boundary.txt`.

| Observation | Session 1 | Session 2 |
|---|---|---|
| Before gesture | `.ejs_start_button` visible, text `START GAME`, `started=false`, `paused=true` | same |
| After real Playwright click | `started=true`, `paused=false`, `failedToStart=false`, `ejsVersion=4.2.3`, `gameUrl=/rom`, canvas `2176×1632`, `document.activeElement.id=game` | same |
| Frame counter `_get_current_frame_count()` | `4 → 419 → 539` (pre-input), `813` (after DPAD_RIGHT), `1203` (after BUTTON_1) | `4 → 430 → 551`, `833`, `1221` |
| Console errors / HTTP ≥400 / failed requests | `0 / 0 / 0` | `0 / 0 / 0` |
| Recognisable frame after isolated DPAD_RIGHT | yes, 4061 distinct colours | yes, 4061 distinct colours |
| Frame after isolated BUTTON_1 | **2 colours (blank)** | **2 colours (blank)** |

The player page sets `EJS_core='snes9x'` and `EJS_pathtodata='https://cdn.emulatorjs.org/4.2.3/data/'` in source; the runtime object at `EJS_emulator.config` exposed `gameUrl=/rom` but no `core`/`dataPath` key at the probed path, so those two are **source-level facts, not runtime-asserted** in this run.

## Keyboard input at the core boundary

Instrumentation wrapped `EJS_emulator.gameManager.simulateInput` and `EJS_emulator.gameManager.functions.simulateInput` (the latter is `Module.cwrap("simulate_input", "null", ["number","number","number"])`) **after** the Start Game click and **before** any key was delivered. Each session produced 8 logged calls: one high-level and one cwrap call for each of press and release, for each of the two isolated keys.

Live key-to-button map read from `EJS_emulator.defaultControllers[0]` (index → key → SNES button):

```text
0 x → BUTTON_2    1 s → BUTTON_4    2 v → SELECT       3 enter → START
4 up arrow → DPAD_UP   5 down arrow → DPAD_DOWN   6 left arrow → DPAD_LEFT
7 right arrow → DPAD_RIGHT    8 z → BUTTON_1    9 a → BUTTON_3
10 q → LEFT_TOP_SHOULDER   11 e → RIGHT_TOP_SHOULDER
```

Core-boundary call log (session 1; session 2 is equivalent, see the per-session files):

```text
001  gameManager.simulateInput   player=0 index=7 value=1 t=11587ms   (DPAD_RIGHT down)
002  cwrap(simulate_input)       player=0 index=7 value=1 t=11587ms
003  gameManager.simulateInput   player=0 index=7 value=0 t=11842ms   (DPAD_RIGHT up)
004  cwrap(simulate_input)       player=0 index=7 value=0 t=11842ms
005  gameManager.simulateInput   player=0 index=8 value=1 t=16135ms   (BUTTON_1 down)
006  cwrap(simulate_input)       player=0 index=8 value=1 t=16135ms
007  gameManager.simulateInput   player=0 index=8 value=0 t=16388ms   (BUTTON_1 up)
008  cwrap(simulate_input)       player=0 index=8 value=0 t=16388ms
```

Index 7 = DPAD_RIGHT, index 8 = BUTTON_1. Input reached the core boundary in both sessions. **No visible frame change followed DPAD_RIGHT** (before and after PNGs are byte-identical); the proof for that key is the call log, not the pixels.

## Exact failure: BUTTON_1 blank state

After the isolated `z` press/release, the canvas becomes a 2-colour image (`#000000` plus the page background `#10131a`) within 6 s in **both** sessions, with SHA-256 `00de8237ee5be308614ddce89b099eeadbcb401e530b3b70add6286080395748`. The emulator loop is not halted (`_get_current_frame_count()` 539→1203 and 551→1221), `paused` remains `false`, and the WebGL context is not lost in exploratory checks. Exploratory probes showed the same 2-colour state after START (`enter`), after repeated A/B/SELECT presses, and after up to 45 s of waiting; no recognisable frame ever returned. Therefore **no recognisable in-game frame exists after the full DPAD_RIGHT + BUTTON_1 input sequence**, and playability is not established. The pinned upstream project documents placeholder/skip-build ROMs, which is a plausible but unverified explanation for the blank scene transition; it is not asserted as a finding.

## Evidence index (SHA-256, dimensions, distinct colours)

Distinct-colour counts use a 256×192 downsample of the decoded PNG. Older top-level PNGs come from the previous, superseded run and are retained only for comparison; their `04-after-input.png` is the original 2-colour failure. The run-specific PNGs are the ones for this task.

| Evidence | Path | SHA-256 | Dimensions | Colours |
|---|---|---|---|---|
| Start affordance (old) | `evidence/01-start-button.png` | `7d6fc8047e7cb7a69d6da681a8f98c98cf83fff59550f5647e10de3cac27d2fb` | 1280×1015 | 769 |
| Rendered scene (old) | `evidence/02-before-input.png` | `abd3d51fcc7eab35cd2848dbe3f3121ec84d38242e7050d74ca620511df0bf58` | 1088×817 | 4481 |
| Full page (old) | `evidence/03-player-full.png` | `e5bb2ecae06f0bf43010b1c23a7c8d539476c47ffedc2a0c5e5e5b11eddedbb8` | 1280×1015 | 5414 |
| Blank after combined input (old) | `evidence/04-after-input.png` | `530341296068e25abafd93bb74a6eda8511012d696ef5d222a9b43faca3143bc` | 1088×817 | 2 |
| Start button, session 1 | `evidence/run-2026-11-28/session-1/01-start-button.png` | `dd292622537a43e44cd4c125fb5e26f2935f79718a49e467b9f67396dbbc5982` | 416×92 | 1282 |
| Before-frame, session 1 | `evidence/run-2026-11-28/session-1/02-before-frame.png` | `03f2007b91a48c0b7ae9a4b74efd253d7017e5455586d07adb9c9b99a9910d68` | 2176×1634 | 4061 |
| Recognisable after-frame (after DPAD_RIGHT), session 1 | `evidence/run-2026-11-28/session-1/03-after-dpad-frame.png` | `03f2007b91a48c0b7ae9a4b74efd253d7017e5455586d07adb9c9b99a9910d68` | 2176×1634 | 4061 |
| Blank after BUTTON_1, session 1 | `evidence/run-2026-11-28/session-1/04-after-button1.png` | `00de8237ee5be308614ddce89b099eeadbcb401e530b3b70add6286080395748` | 2176×1634 | 2 |
| Full player page, session 1 | `evidence/run-2026-11-28/session-1/05-player-page.png` | `f495fc71b0a26b779246609b00454f1c1a9dc76151e7000647d3a52b9e4916b7` | 2560×2030 | 591 |
| Start button, session 2 | `evidence/run-2026-11-28/session-2/01-start-button.png` | `dd292622537a43e44cd4c125fb5e26f2935f79718a49e467b9f67396dbbc5982` | 416×92 | 1282 |
| Before-frame, session 2 | `evidence/run-2026-11-28/session-2/02-before-frame.png` | `03f2007b91a48c0b7ae9a4b74efd253d7017e5455586d07adb9c9b99a9910d68` | 2176×1634 | 4061 |
| Recognisable after-frame (after DPAD_RIGHT), session 2 | `evidence/run-2026-11-28/session-2/03-after-dpad-frame.png` | `03f2007b91a48c0b7ae9a4b74efd253d7017e5455586d07adb9c9b99a9910d68` | 2176×1634 | 4061 |
| Blank after BUTTON_1, session 2 | `evidence/run-2026-11-28/session-2/04-after-button1.png` | `00de8237ee5be308614ddce89b099eeadbcb401e530b3b70add6286080395748` | 2176×1634 | 2 |
| Full player page, session 2 | `evidence/run-2026-11-28/session-2/05-player-page.png` | `f495fc71b0a26b779246609b00454f1c1a9dc76151e7000647d3a52b9e4916b7` | 2560×2030 | 591 |
| Old core input log | `evidence/input-boundary.txt` | `198e597c3a5f49e11d91d8a62a9a9f4b6087057c7045c6c6daf5ef1ae5af8cf3` | n/a | n/a |
| Session 1 JSON + log | `evidence/run-2026-11-28/session-1/session.json`, `input-boundary.txt` | see directory | n/a | n/a |
| Session 2 JSON + log | `evidence/run-2026-11-28/session-2/session.json`, `input-boundary.txt` | see directory | n/a | n/a |
| Combined summary | `evidence/run-2026-11-28/summary.json` | see directory | n/a | n/a |

## Honest claim scope

**Proven in this run (host-local fallback only):** pinned assets match; the shipped `serve.py` handles `GET` and `HEAD` correctly; a real user gesture starts EmulatorJS 4.2.3 and produces a recognisable rendered garden scene; the frame counter advances; keyboard DPAD_RIGHT and BUTTON_1 reach the `simulate_input` core boundary with a verified key map; two independent clean browser sessions produced the same results with zero console errors, zero HTTP ≥400 and zero failed requests.

**Not proven / INCONCLUSIVE:** real Kiri-backed `gamecompose up`, `ps` and `logs` lifecycle (container never created); any in-game *response* to input (DPAD_RIGHT produced a byte-identical frame; BUTTON_1 produced a permanent 2-colour blank); gamepad passthrough, audible audio, save/load, reconnect/blur behaviour, latency; console/headless parity; any platform or guest-OS target other than the browser-local Linux container in this manifest (Windows, macOS, SteamOS and PS3 remain unsupported/unverified). No production service, 8788, push, merge or deploy was touched.
