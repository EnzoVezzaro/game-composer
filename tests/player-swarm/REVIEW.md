# Independent review: G3 player input-correlation evidence

## Scope and source

This review inspects the committed browser evidence without opening or restarting Kiri. The checkout `HEAD` reviewed is `97bcddf64ac5e820518b6aa1a209213fbfce4e96` (`test(e2e): capture G3 Kiri browser evidence`), and `main` contains this commit. The captured run identifies its repository revision as `c99b4ded6a576f52e54f7d8ee850892add1bfb13`.

## Findings

- **Control page availability: observed.** The player root returned HTTP 200 in both browser sessions, with the expected “8-Bit Table Tennis” title and heading. This establishes that the player HTML shell was served.
- **Control/status endpoints: unavailable or unverified.** `/status` returned 404. `/checkpoint`, `/rom`, and `/jsnes.js` each timed out at the recorded 3000 ms bound. The Play button was enabled, but Save and Load save were disabled and the status field was empty. These observations do not establish a functioning emulator control or stream path.
- **Input delivery: attempted, game receipt unproven.** In each visible Chromium context, the runner clicked Play and held ArrowUp for 400 ms. The report records the browser keyboard action and timestamps, but there is no game-side acknowledgement or usable canvas showing that the game received the input.
- **Playable display: not observed.** Both sessions reported zero `#screen canvas` elements before input and recorded `canvas: null` afterward. The screenshots are browser viewport captures, explicitly not emulator display frames. Within each session, before and after screenshot SHA-256 values are identical (`6e3536d55c25b5e7d33e709543f254c5a46d86bd7edc9037c54278b01d744812` before; `7eb89e91db4a5d88b031bd7b3add675f9595047f1cce5640e8ac929ade18f3da` after). The unchanged page capture and absent canvas provide no visible input-correlated display change.

## Verdict

The evidence supports **player shell/control-page availability only**. It does **not** show a playable stream, a usable emulator display, or a display change correlated with ArrowUp. The captured runner's `INCONCLUSIVE` verdict is appropriately cautious; a PASS for playable input/display behavior would not be supported by these artifacts.

## Evidence references

- `tests/e2e/artifacts/report.json` — endpoint results, session metadata, keyboard action, canvas counts, frame hashes, and original verdict.
- `tests/e2e/artifacts/session-1-before.png`, `session-1-after.png`, `session-2-before.png`, `session-2-after.png` — browser viewport captures, not game frames.
- `tests/e2e/run-g3.mjs` — capture procedure and distinction between browser screenshots and pixel reads from `#screen canvas`.

No browser run, service restart, or product change was performed for this review.
