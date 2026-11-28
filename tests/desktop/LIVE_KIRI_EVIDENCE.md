# Live Kiri lifecycle evidence

Run from the repository root with the local Python environment that has the
Game Composer dependencies installed:

```sh
GAME_COMPOSER_LIVE_KIRI=1 GAMECOMPOSER_PYTHON="$PWD/.venv/bin/python" \
  node --test tests/desktop/kiri-live-lifecycle.test.cjs
```

The test uses the same `createPythonApiTransport` bridge and SDK lifecycle
client wired by `desktop/src/main.cjs`. Successful run on 2026-11-28 UTC:

| UTC timestamp | Action | Result |
| --- | --- | --- |
| 2026-11-28T04:14:14.214Z | `up` | `nes: started http://127.0.0.1:57492/` |
| 2026-11-28T04:14:14.605Z | `status` | `nes: running http://127.0.0.1:57492/` |
| 2026-11-28T04:14:15.312Z | `GET /` | HTTP 200, `text/html`, 3,544 bytes |
| 2026-11-28T04:14:15.334Z | `GET /jsnes.js` | HTTP 200, `text/javascript`, 135,545 bytes |
| 2026-11-28T04:14:15.353Z | `GET /rom` | HTTP 200, `application/octet-stream`, 40,976 bytes |
| 2026-11-28T04:14:15.354Z | `down` | `nes: removed; saves and user data preserved` |
| 2026-11-28T04:14:15.826Z | `status` | `nes: absent` |

The HTML response contains the player page with a Play button and loads the
emulator and ROM assets successfully. No visual frame was captured: the CUA
inventory returned `Browsers: Error: the browser access host is unavailable`
with no browser entries; native window clicks returned `noWindowsAvailable`,
and binding Google Chrome timed out with `timeoutReached`. Thus the Kiri local
browser route and its assets are live, but image evidence of the rendered frame
could not be obtained in this session.

The live test is opt-in because it starts and removes a real Kiri container.
