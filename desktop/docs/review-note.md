# Desktop integration review note

## Implemented

- Electron opens a YAML config through the native file picker, validates and normalizes it through `gamecomposer.api.execute`, then parses the API's JSON output through the SDK's `parseConfig` export.
- The renderer receives only narrow project and lifecycle methods through `contextBridge`; Node integration stays disabled and context isolation stays enabled.
- Lifecycle buttons call `createGameComposerClient` with a transport that invokes the Python API using the selected config path and project directory.
- The UI displays parsed config JSON and Python API output/errors without assuming a lifecycle result schema.

## Runtime requirements

- Build the SDK before launching Electron so `sdk/dist/index.js` exists.
- Install the Python package dependencies (`python3 -m pip install -e .`) and Electron dependencies; `GAMECOMPOSER_PYTHON` selects a non-default Python interpreter.
- Real lifecycle execution depends on the API and its Kiri runtime requirements. Bridge tests validate project inspection and error propagation but do not launch a game.
