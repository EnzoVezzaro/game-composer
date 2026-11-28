# SNES example E2E evidence — Pocket Bugs / EmulatorJS 4.2.3

**Status: PASS — scoped.** Launch, asset delivery, browser rendering, and keyboard-input delivery passed on the recorded host/browser. This is **not** a full playability claim under `docs/PLAYER-UX.md` §10: gamepad, audible audio, saves, latency, and the full error taxonomy were not exercised.

## Run identity

- Date/time: 2026-11-27 22:32–23:00 EST (HTTP server date 2026-11-28 03:55–04:00 GMT).
- Repository revision: `321e188727d82dca419181c143d700a8f66febc3`, branch `EnzoVezzaro/gc-snes-hy4-e2e` (same commit as `main`); manifest `examples/snes/gamecomposer.yml` unchanged.
- Host: macOS (darwin), Python 3.14.7, Kiri CLI `~/.kiri/bin/kiri`, Playwright 1.64.0 driving headed Google Chrome 158.0.8127.38, viewport 1280×900, device scale factor 2.
- Service: container `gc-bac27303af6d-snes`, image `gamecomposer-bac27303af6d-snes:local`, player URL `http://127.0.0.1:55083/`.

## Pinned assets

| Asset | URL | Expected SHA-256 | Observed | Result |
|---|---|---|---|---|
| EmulatorJS loader | `https://cdn.emulatorjs.org/4.2.3/data/loader.js` | `69e0903bf1e2f62ced78895e7e511fa26e11316f7eb734925c35e919ba1287b2` | 7594 bytes, same digest | match |
| Pocket Bugs ROM | `https://raw.githubusercontent.com/eoinjordan/snes-studio/6582d92d990ab91bed24064a431c757c576b16f4/web/public/roms/pocket-bugs.sfc` | `f1e3c67382b2de3a4dc25fffe0f026085977b0ab4169d9b5181b93674a69efad` | 262144 bytes, same digest | match |

Commands used (run from the repository root):

```sh
curl -sS -L --fail --max-time 60 https://cdn.emulatorjs.org/4.2.3/data/loader.js -o /tmp/ejs-loader.js
shasum -a 256 /tmp/ejs-loader.js
curl -sS -L --fail --max-time 120 https://raw.githubusercontent.com/eoinjordan/snes-studio/6582d92d990ab91bed24064a431c757c576b16f4/web/public/roms/pocket-bugs.sfc -o /tmp/pocket-bugs.sfc
shasum -a 256 /tmp/pocket-bugs.sfc
```

## Launch and HTTP delivery

```sh
python3 -m venv /tmp/gc-venv && /tmp/gc-venv/bin/python -m pip install -q -e .
/tmp/gc-venv/bin/gamecompose --file examples/snes/gamecomposer.yml config
/tmp/gc-venv/bin/gamecompose --file examples/snes/gamecomposer.yml --no-open up
/tmp/gc-venv/bin/gamecompose --file examples/snes/gamecomposer.yml ps
```

- `config`: valid normalized JSON; source URLs and digests as pinned above.
- `up`: `snes: started http://127.0.0.1:55083/` (exit 0). Earlier rebuild cycle returned port `54869`; the final build returned `55083`.
- `ps`: `snes: running http://127.0.0.1:55083/`; `logs`: empty.
- HTTP after `up`: `GET /` 200 `text/html` (1471 B), `GET /emulator.js` 200 `text/javascript` (7594 B, digest matches), `GET /rom` 200 `application/octet-stream` (262144 B, digest matches), `GET /missing` 404.
- `HEAD /rom` 200 with `Content-Length: 262144` after the fix (was `501 Unsupported method ('HEAD')` before it). EmulatorJS uses this HEAD probe to seed its ROM browser cache.

## Browser rendering and input

A temporary Playwright script (not committed) loaded the player in headed Chrome:

- Before the gesture: `.ejs_start_button` visible with text `START GAME`, `started=false`, `paused=true`.
- After clicking Start Game: `started=true`, `paused=false`, `failedToStart=false`, `EJS_emulator.ejs_version=4.2.3`, `config.system=snes9x`, `config.gameUrl=/rom`, `config.dataPath=https://cdn.emulatorjs.org/4.2.3/data/`, backing canvas `2176x1632`, `document.activeElement.id=game`.
- Emulator loop advancing: `Module._get_current_frame_count()` returned `210` then `314` two seconds later.
- Console errors: 0. HTTP responses ≥ 400: 0. Failed requests: 0.
- Keyboard input instrumented at the EmulatorJS core boundary (`gameManager.simulateInput`, backed by `Module.cwrap("simulate_input", ...)`):

  ```text
  arrow-right / z / enter / arrow-left / x →
  [[0,7,1],[0,7,0],[0,8,1],[0,8,0],[0,3,1],[0,3,0],[0,6,1],[0,6,0],[0,0,1],[0,0,0]]
  ```

  Index 7=`DPAD_RIGHT`, 8=`BUTTON_1`, 3=`START`, 6=`DPAD_LEFT`, 0=`BUTTON_2`; each press is paired with a release. The live `controls[0]` map showed keycodes 13→START, 37–40→DPAD, 90→BUTTON_1, 88→BUTTON_2, 86→SELECT.
- Visible response: canvas frame SHA-256 changed from `abd3d51fcc7e…` (rendered garden scene) to `530341296068…` (blank transition state) during the input sequence. The exact in-game transition timing varies by scene/text state; the definitive input evidence is the `simulate_input` call log above.

## Fixes made during this run

1. `examples/snes/image/serve.py`: added `do_HEAD` (shared route resolution) so EmulatorJS's HEAD probe returns 200 with the correct `Content-Length` instead of 501.
2. `examples/snes/image/player.html`: `EJS_startOnLoaded = false` and an explicit hint. Programmatic auto-start is not a trusted user gesture, so Chromium kept the AudioContext suspended and the WebGL canvas black until a manual click; the Start Game button supplies that gesture. Headless verification before the fix showed 1 distinct canvas color before a click and 14 colors with recognisable gameplay after one.
3. `examples/snes/image/player.html`: inline empty favicon to remove the browser's automatic `/favicon.ico` 404 from the console.

Each change was rebuilt with `gamecompose down`, `kiri rmi gamecomposer-bac27303af6d-snes:local`, then `gamecompose --no-open up`.

## Findings and limits

- Headless Chromium did not present new WebGL frames, so frame-count and input evidence were collected in headed Chrome. This is a capture limitation, not a product failure.
- Rendering requires browser internet access to `cdn.emulatorjs.org` for the core and WebAssembly, as documented in the example README.
- Not verified: gamepad passthrough, audible output, in-game save/load, reconnect/blur behavior, and latency. Per `docs/PLAYER-UX.md` §10 the player surface remains **contract-ready / unverified** beyond the scoped checks above.
- Cleanup: `gamecompose down` and removal of the regenerable `examples/snes/.gamecomposer/` download cache. No push or merge was performed.

## Evidence index

| Evidence | Path | SHA-256 | What it proves |
|---|---|---|---|
| Start affordance before gesture | `evidence/01-start-button.png` | `7d6fc8047e7cb7a69d6da681a8f98c98cf83fff59550f5647e10de3cac27d2fb` | Player loads with explicit Start Game button and updated hint. |
| Rendered canvas before input | `evidence/02-before-input.png` | `abd3d51fcc7eab35cd2848dbe3f3121ec84d38242e7050d74ca620511df0bf58` | Game scene rendered after the user gesture. |
| Full player page | `evidence/03-player-full.png` | `e5bb2ecae06f0bf43010b1c23a7c8d539476c47ffedc2a0c5e5e5b11eddedbb8` | Browser-local player, menu, and game rendering together. |
| Frame after input sequence | `evidence/04-after-input.png` | `530341296068e25abafd93bb74a6eda8511012d696ef5d222a9b43faca3143bc` | Observable frame change following keyboard input. |
| Core-boundary input log | `evidence/input-boundary.txt` | `198e597c3a5f49e11d91d8a62a9a9f4b6087057c7045c6c6daf5ef1ae5af8cf3` | `simulateInput` calls and key→SNES-button map. |
