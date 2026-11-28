# Game Composer Desktop Shell

Electron desktop client for selecting a `gamecomposer.yml`, inspecting its validated configuration, and running `up`, `status`, or `down` through the shared `gamecomposer.api.execute` Python API.

## Run

From the repository root, install the desktop dependency and start the shell:

```sh
cd desktop
npm install
npm start
```

The shell expects the repository's Python package and dependencies to be importable from the repository root. Set `GAME_COMPOSER_PYTHON` to use a different Python executable. `npm run check` performs syntax checks and runs adapter tests against the real Python API.

See [`docs/assumptions.md`](docs/assumptions.md) for lifecycle contract mapping, cancellation behavior, and packaging limitations.
