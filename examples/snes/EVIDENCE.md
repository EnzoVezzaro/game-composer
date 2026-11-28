# SNES runtime evidence

The owner acceptance run is `tests/e2e-desktop/artifacts/snes-rooftop-run/report.json` with per-session JSON and PNG frames. Command:

```sh
GAMECOMPOSER_PYTHON=/tmp/gc-snes-black-venv/bin/python node tests/e2e-desktop/run.cjs snes 2
```

Both fresh sessions passed: recognisable idle frame, increasing snes9x frame counter, `/rom` fetched, mapped Start plus held Right changed 22.56% and 22.79% of pixels compared with idle changes of 0.12% and 0.42%. Each run stopped its own Kiri container; neither used forced cleanup.

The screenshot files are `session-1/10-idle-start.png`, `session-1/21-after-input.png`, `session-2/10-idle-start.png`, and `session-2/21-after-input.png`. The corresponding session JSON records the SHA-256, frame counts, controls, container freshness, and result details.

For the tested controls and local desktop path, the result demonstrates a visible in-game frame change correlated with input. It does not separately establish physical gamepad support or audible output.
