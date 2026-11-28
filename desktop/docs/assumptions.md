# Desktop integration contract

- Electron is retained as the desktop host. In this source checkout, the repository root is the Python working directory; `GAME_COMPOSER_PYTHON` selects the interpreter and defaults to `python3`.
- The selected YAML/YML path is sent over Electron IPC. The main process invokes `gamecomposer.api.execute(path, "config")`, so parsing, schema validation, normalization, and service ordering remain owned by the Python API. The returned normalized config is displayed as JSON.
- Lifecycle requests use the SDK operation names `up`, `down`, and `status` and its `configPath` option. Electron's main process passes the selected path to the Python API; the Python API remains responsible for runtime dispatch. Results are currently human-readable strings, as defined by `gamecomposer.api.execute`.
- The SDK contract defines a TypeScript `LifecycleTransport` and client facade; the desktop IPC adapter implements the same request shape in CommonJS because Electron's main/preload entry points are CommonJS. No SDK package is bundled or compiled by this shell.
- Cancellation is forwarded to the spawned Python child through `AbortSignal`; the renderer does not currently expose a cancel control or progress events.
- Source checkout integration is implemented. Packaged distribution still needs an explicit Python runtime/package strategy and a reliable repository/module root; this shell does not bundle Python or `gamecomposer`.
