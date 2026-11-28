# Game Composer

Game Composer describes a game session in `gamecomposer.yml` and launches it through the local Kiri runtime. A manifest declares the guest environment, emulator, game asset, controls, resources, storage, network, and player output. Kiri is a Docker-API-compatible container runtime; Game Composer has **no user-managed Docker dependency** — no Docker daemon, Docker CLI, or Compose file to install. Its adapter builds and runs Linux container images through Kiri's own CLI on the operator's behalf.

## Current status

- **Working:** Python CLI manifest validation (`config`), SHA-256 checked HTTPS downloads, Kiri lifecycle (`up`, `ps`/`status`, `logs`, `stop`, `down`), and browser-player NES and SNES examples. Source-implemented but not yet proven playable: rendered frames, audio, and physical controller response.
- **Locally checked at closeout:** `gamecompose --help` and `gamecompose config` on the root, NES, and SNES manifests (Python 3.10+ with PyYAML/jsonschema installed from `pyproject.toml`). Read-only `kiri version` / `kiri ps` confirmed the host runtime and observed launched `gamecomposer-…:local` images / `gc-…` containers with loopback port mappings.
- **Prototype:** the Electron shell in `desktop/` shows an explicit unverified state and is not wired to the Python runtime. The separate `gamecomposer/desktop.py` is a small Tk client that *does* delegate to the same `gamecomposer.api.execute` as the CLI; the `sdk/` package is a TypeScript scaffold with unit tests, not an integrated host service.
- **Not implemented:** native streaming from a remote host, public game catalog, cross-host scheduling, a web control surface, or a guest OS other than Linux containers.
- **OS support:** the schema recognizes Linux, Windows, macOS, and SteamOS so manifests can describe intent, but the Kiri adapter currently launches Linux container guests only and fails preflight for the other OS values. Host-level Kiri support is tracked in `docs/PLATFORM-MATRIX.md`.

## Quick start

Requirements: macOS or Linux, Python 3.10+, and an installed, running Kiri CLI available as `kiri` on `PATH` (or a standard install location). Installing this package provides the `gamecompose` / `game-compose` entry points and pulls in PyYAML and `jsonschema`.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -e .
gamecompose config
gamecompose up
```

`config` is safe to run first: it validates and normalizes the manifest without starting anything. For an explicit manifest, add `--file` / `-f`; use `--no-open` to keep the player URL in the terminal instead of opening a browser.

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

`gamecomposer.yml` is the default project. `apiVersion: gamecomposer.dev/v0.2` supports a local project-relative `path` or an HTTPS `url`; URL sources require a SHA-256 digest and accept an optional `maxBytes`. Local paths must exist and resolve inside the project directory. This example is intentionally explicit:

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

`config` parses, schema-validates, resolves project paths, checks dependency order, and prints normalized JSON without starting a process. `up` starts requested services on Kiri (including their transitive dependencies), builds a declared image, and verifies URL assets against their digests. `ps`/`status`, `logs`, `stop`, and `down` report and manage services owned by that manifest; `stop`/`down` run in reverse dependency order and refuse to stop a prerequisite with an active dependent. `down` removes containers but keeps declared save and user-data directories. Exit codes are `0` success, `2` invalid input, `1` runtime failure.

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

See `docs/acceptance.md` for evidence expectations. During closeout, `gamecompose --help` and `gamecompose config` were executed successfully against the root, NES, and SNES manifests; `kiri version` and `kiri ps` were run read-only. These establish CLI/schema wiring and Kiri container orchestration only. A successful Kiri start plus HTTP 200 for the player, emulator asset, and ROM would prove asset/runtime delivery — not controller compatibility, audible output, or low-latency remote streaming. No completed E2E pass record exists, so playability is **not** claimed for either example. These updates resolve review findings R2 (Docker wording) and R5 (CLI documented before it existed) with the implemented artifacts; the remaining findings stay tracked in `docs/REVIEW-NOTES.md`.

## License

No root project license has been selected. Third-party code and assets retain their own licenses; the example-specific notices are in the corresponding folders.
