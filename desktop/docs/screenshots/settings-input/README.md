# Settings > Controllers & input: real-app screenshots

Captured 2026-11-29 from the real Electron app on branch `EnzoVezzaro/gc-settings-input`
(base `origin/main` 9408b88), macOS arm64, Python 3.12.9. To reproduce:

    GAMECOMPOSER_PYTHON=<repo .venv python> npx electron scripts/capture.cjs \
      docs/screenshots/settings-input docs/screenshots/settings-input/capture-steps.cjs

How they were taken:

- `scripts/qa-launch.cjs` guards the app: `up`, `stop` and `down` are refused. No container was started, stopped or removed.
- The app used a **throwaway userData folder and a throwaway Library data folder**, both deleted afterwards. The owner's settings, Library, running app and `gc174-acceptance` were not touched.
- The throwaway Library got one saved controller profile (`Couch Game Boy pad`, based on `gb-pad`) and one saved game (`Flooder`, Game Boy). Both were added through the real `library.addController` / `library.add` requests.
- The Game Boy default was changed to **Xbox-style gamepad** through the real select, then saved with `settings:save`. It was chosen because it is *not* the suggestion (the Library pad is suggested), so the Create shot shows that the setting is read.
- The key press is a real `keydown` (`x`) dispatched on the document. No physical gamepad was connected, so the gamepad line shows the empty state. Live gamepad polling is covered by unit tests only (see below).
- `capture-report.json` records the row text, the saved defaults, the Test input state after the key press, the link URLs and the Create picker values for each theme.

| File | What it shows |
| --- | --- |
| `input-{light,dark}-defaults.png` | The renamed section, a one-line note on what it drives, the Library link, then one row per platform (clean name + console art) with its default, its source (Suggested / Your choice · Registry / Library), the consoles it covers, and Reset to suggested |
| `input-{light,dark}-test-keypress.png` | Test input for Game Boy · Xbox-style gamepad: gamepads line, `Keyboard x → a`, and the `a` row lit in the mapping table (console button / gamepad / keyboard). The phone controller pointer is below |
| `about-{light,dark}-repo-links.png` | Updates and About: "See new releases on GitHub" under Updates, plus a Project block with Source code, Report an issue and Releases (these open in the default browser) |
| `create-{light,dark}-preselected.png` | Create > Library set > Flooder: Console = Game Boy (gambatte), Controller = **Xbox-style gamepad**, which is the Settings default, not the first option |

Not shown: a physical gamepad press (no gamepad was connected on the capture host) and the macOS Help menu (a native menu, which `capturePage` cannot capture; it is covered by `test/sponsor-links.test.cjs`).
