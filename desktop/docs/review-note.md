# Desktop shell integration note

## Implemented

- The preload exposes a narrow IPC API for choosing a YAML manifest, describing it, and invoking the supported SDK lifecycle operations (`up`, `down`, `status`).
- The main-process adapter runs `gamecomposer.api.execute` in a Python child process rooted at the repository. Config requests return the API's normalized JSON mapping; lifecycle requests return its text output.
- Adapter tests cover a valid manifest through the real Python API, invalid operation rejection, and API error propagation.

## Limits and evidence

- `npm run check` validates JavaScript syntax and runs the adapter tests. It does not start Electron or call a live Kiri runtime lifecycle operation.
- The Python package and its dependencies must be installed in the selected interpreter. Use `GAME_COMPOSER_PYTHON` when `python3` is not the environment containing `gamecomposer`.
- Packaged app distribution remains outside this change; Python bundling and locating the API in a packaged install still need a packaging design.
- The SDK lifecycle transport's generic result is runtime-defined; the Python API currently returns human-readable text.
