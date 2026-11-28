# Game Composer

Game Composer describes a game session in `gamecomposer.yml` and launches it through the local Kiri runtime. A manifest declares the guest environment, emulator, game asset, controls, resources, storage, network, and player output. The runtime is Kiri; Game Composer does not invoke Docker CLI.

## Current status

- **Working:** Python CLI manifest validation, SHA-256 checked URL downloads, Kiri lifecycle (`config`, `up`, `ps`/`status`, `logs`, `stop`, `down`), a browser-based NES example, and a TypeScript SDK scaffold.
- **Prototype:** Electron desktop shell. It currently shows an explicit unverified state; it is not yet wired to the Python runtime.
- **Not implemented:** native streaming from a remote host, public game catalog, cross-host scheduling, or a guest OS other than Linux containers.
- **OS support:** the schema recognizes Linux, Windows, macOS, and SteamOS so manifests can describe intent, but the Kiri adapter currently launches Linux container guests only and fails preflight for the other OS values.

## Quick start

Requirements: macOS or Linux, Python 3.10+, and an installed, running Kiri CLI available as `kiri` on `PATH`.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -e .
gamecompose config
gamecompose up
```

`up` validates both remote assets against the manifest's SHA-256 values, builds the Kiri guest image, starts the service, and opens its loopback player URL. Use `gamecompose --no-open up` to keep the URL in the terminal. The default project is `gamecomposer.yml`.

To launch the SNES homebrew example instead:

```sh
gamecompose --file examples/snes/gamecomposer.yml up
```

The SNES example uses EmulatorJS 4.2.3 and the open-source *Pocket Bugs* ROM. The manifest pins exact URLs and digests. See [the SNES example notes](examples/snes/README.md) for attribution and external CDN requirements.

Stop or remove runtime sessions with:

```sh
gamecompose ps
gamecompose logs nes
gamecompose down
```

For the SNES project, pass `--file examples/snes/gamecomposer.yml` to each command.

## Manifest

`gamecomposer.yml` is the default project. `apiVersion: gamecomposer.dev/v0.2` supports a local project-relative `path` or HTTPS `url` plus a required SHA-256 for each emulator/game source. This example is intentionally explicit:

```yaml
services:
  nes:
    environment:
      os: linux
      build: ./examples/nes/image
    emulator:
      source:
        url: https://unpkg.com/jsnes@2.1.0/dist/jsnes.min.js
        sha256: 84946f0dae4bcf3b2dfebe84ad3bfeb1dbcb413bd9b1a69e1f45910a95fd7b41
    game:
      title: 8-Bit Table Tennis
      platform: nes
      source:
        url: https://github.com/mike42/8bit-table-tennis/releases/download/v1.0/table_tennis_v1.0.nes
        sha256: 05122457672f95fcf2ee518c3f37e506617725c2d031100b1b1c8b7785068ea3
```

The real manifest includes the complete runtime and player settings. URL sources are downloaded to a content-addressed project cache, checked against their declared digest, and mounted read-only. A mismatch aborts launch.

## CLI

```text
gamecompose [--file MANIFEST] [--no-open] config
gamecompose [--file MANIFEST] up [SERVICE ...]
gamecompose [--file MANIFEST] ps|status|logs|stop|down [SERVICE ...]
```

`config` parses, schema-validates, resolves project paths, and prints normalized configuration without starting a process. `up` starts requested services on Kiri. `ps`/`status`, `logs`, `stop`, and `down` report and manage services owned by that manifest. `down` keeps declared save and user-data directories.

## Components and docs

- [Architecture](docs/architecture.md) — runtime boundaries and current Kiri support.
- [User guide](docs/user-guide.md) — setup, manifests, lifecycle, and troubleshooting.
- [Manifest specification](docs/GAMECOMPOSER-SPEC.md) and [JSON Schema](specs/game-compose.schema.json).
- [Interfaces](specs/interfaces-v0.1.md) — CLI, SDK, desktop, and browser boundaries; see status notes for implemented vs planned APIs.
- [Platform matrix](docs/PLATFORM-MATRIX.md), [player UX](docs/PLAYER-UX.md), [landscape](docs/research/project-landscape.md), and [review notes](docs/REVIEW-NOTES.md).
- [E2E strategy](tests/e2e-strategy/STRATEGY.md) and [evidence template](tests/e2e-strategy/REPORT_TEMPLATE.md).
- [Desktop shell](desktop/README.md) — prototype status and remaining integration seam.
- [Roadmap](docs/roadmap.md) and [acceptance](docs/acceptance.md).

## Runtime and safety boundaries

- Game Composer calls Kiri's CLI/API; it does not run Docker CLI or bring up a Docker daemon.
- Kiri runs Linux containers. Windows, macOS, and SteamOS guest requests are accepted by the schema but rejected before launch by the current adapter.
- This repository does not bundle commercial ROMs, BIOS files, proprietary keys, or console firmware. Example game sources are homebrew and identified with their licenses.
- URL sources must use HTTPS and include SHA-256. Asset sizes can be bounded with `maxBytes`. Save paths must remain inside the project directory.
- Local player links bind to loopback. The example uses the operator's browser to render the game; it is not remote/Internet game streaming.
- The declared controller map is descriptive. Keyboard controls work in the NES player; actual gamepad behavior must be verified per browser/device. SNES gamepad mapping is supplied by EmulatorJS and the web browser.

## TypeScript SDK and desktop app

The `sdk/` package contains TypeScript manifest/configuration and lifecycle types with a unit-test scaffold. It does not yet share a running host service with the Python CLI. The Electron `desktop/` shell is likewise a scaffold: it displays an unverified contract and disables lifecycle actions until an adapter is connected. Neither is presented as a fully integrated production surface.

## Verification

See `docs/acceptance.md` for evidence expectations. A successful Kiri start plus HTTP 200 for the player, emulator asset, and ROM proves asset/runtime delivery. It does not prove controller compatibility, audible output, or low-latency remote streaming; those require separate checks on the target host and browser.

## License

No root project license has been selected. Third-party code and assets retain their own licenses; the example-specific notices are in the corresponding folders.
