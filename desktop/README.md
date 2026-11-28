# Game Composer Desktop

Electron desktop shell for opening a `gamecomposer.yml` project, parsing it with the Game Composer SDK, and invoking the SDK lifecycle client.

## Development setup

From the repository root, build the SDK and install the local CLI and desktop dependencies:

```sh
npm --prefix sdk ci
npm --prefix sdk run build
python3 -m pip install -e .
npm --prefix desktop install
```

Then start the desktop shell:

```sh
npm --prefix desktop start
```

The desktop host imports `parseConfig` and `createGameComposerClient` from `sdk/dist/index.js`. Its `LifecycleTransport` invokes `gamecomposer.api.execute` through the selected Python interpreter for both project inspection and `up`, `down`, and `status`. The bridge adds the repository root to `PYTHONPATH`, uses the selected manifest and project directory, and surfaces Python API errors in the project status area. Set `GAMECOMPOSER_PYTHON` when the Python environment with the project dependencies is not the system default.

Run the static syntax check with:

```sh
npm --prefix desktop run check
```

`check` verifies JavaScript syntax, and `npm --prefix desktop test` exercises the Python API bridge against the repository manifest and checks error propagation. Starting the shell also requires Electron, the built SDK, the Python package dependencies, and a working Kiri runtime for operations that launch game environments.
