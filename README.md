<p><img src="desktop/assets/brand/lockup-light.svg" alt="Kitty" width="304" /></p>

# Kitty

**Repository:** [github.com/EnzoVezzaro/game-composer](https://github.com/EnzoVezzaro/game-composer) · **Releases:** [download and changelog](https://github.com/EnzoVezzaro/game-composer/releases) · **Issues:** [report a problem](https://github.com/EnzoVezzaro/game-composer/issues)

Kitty describes a game session in `gamecomposer.yml` and launches it through the local Kiri runtime. A manifest declares the guest environment, emulator, game asset, controls, resources, storage, network, and player output. Kitty invokes the Kiri CLI, not the Docker CLI: there is no user-managed Docker daemon, Compose file, or image to install. Kiri is a Docker-API-compatible container runtime, so the adapter builds and runs container images — through Kiri, not through Docker.

## Current status

- **Working:** Python CLI manifest validation, SHA-256 checked URL downloads, Kiri lifecycle (`config`, `up`, `ps`/`status`, `logs`, `stop`, `down`), a browser-based NES example, and a TypeScript SDK scaffold.
- **Prototype:** Electron desktop app (`desktop/`): template picker, manifest validation and a sandboxes view wired to the Python runtime through the SDK. A real running sandbox has not been verified from the app yet.
- **Not implemented:** native streaming from a remote host, public game catalog, cross-host scheduling, or a guest OS other than Linux containers.
- **Platforms:** Linux is the target host and the only guest OS in scope. macOS is the current development host, with Kiri running through its VM. Windows and SteamOS hosts are out of scope for now. The manifest schema also recognizes Windows, macOS, and SteamOS guest values, but the Kiri adapter rejects them before launch.

## Quick start

Requirements: Linux target host (or macOS development host), Python 3.10+, and an installed, running Kiri CLI available as `kiri` on `PATH`.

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

The SNES example uses EmulatorJS 4.2.3 and the open-source *Kit’s Rooftop Run* ROM. The manifest pins exact URLs and digests. See [the SNES example notes](examples/snes/README.md) for attribution and external CDN requirements.

Stop or remove runtime sessions with:

```sh
gamecompose ps
gamecompose logs nes
gamecompose down
```

For the SNES project, pass `--file examples/snes/gamecomposer.yml` to each command.

### Desktop player window

"Open player" in the desktop app (sandboxes view or menu bar) opens a dedicated native Electron window titled **Kitty player**; it never hands the loopback URL to the system browser. The window is sized to the game view: the NES canvas is 256×240 pixels and is drawn at 4× in the native window, so its content area is **1024×960** (`useContentSize: true`, preserving the 256:240 aspect ratio). The choice is declared in `desktop/src/player-window.cjs` and shared by the IPC and tray paths.

The player's Play / Save / Load commands sit in a translucent overlay over the game. Toggle it with the on-screen **Hide controls (H) / Show controls (H)** button or the **H** key; when hidden, a persistent hint explains how to bring it back. Hiding the overlay only hides its DOM — the canvas, frame loop, WebSocket stream and audio keep running.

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

The CLI is implemented in `gamecomposer/cli.py` and installed as `gamecompose` (alias `game-compose`) by `pyproject.toml`. `--file`/`-f` selects the manifest (default `gamecomposer.yml`), `--no-open` prevents `up` from opening the player URL in a browser, and `--instance`/`-i` selects an instance (default `1`). `--new` allocates a fresh instance for `up`; `ls [--json]` lists all managed containers from Kiri. `gamecompose --help` prints this same surface.

```text
gamecompose [--file MANIFEST] [--no-open] [--instance ID] config [SERVICE ...]
gamecompose [--file MANIFEST] [--no-open] [--instance ID] [--new] up [SERVICE ...]
gamecompose [--file MANIFEST] [--instance ID] ps|status|logs|stop|down [SERVICE ...]
gamecompose [--json] ls
```

`config` parses, validates against `specs/game-compose.schema.json`, resolves project-relative paths, and prints normalized JSON without starting a process. `up` starts requested services on Kiri; selected services include transitive `depends_on` entries. Use `--new up` to start a separate copy, then `-i ID` to address that copy. `ps`/`status`, `logs`, `stop`, and `down` act on exactly the named services of the selected instance; they do not pull in `depends_on`. `stop` refuses a request that would strand an active dependent; `down` removes the selected managed containers but keeps declared save and user-data directories. `ls` reads every managed instance from Kiri, and `ls --json` emits the stable record schema documented in [docs/instances.md](docs/instances.md). Exit codes are 0 on success, 1 for runtime/OS failures, and 2 for invalid input or manifest errors.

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

- Kitty calls the Kiri CLI through an argument vector (`gamecomposer/runtime.py`); it never invokes `docker` or brings up a Docker daemon. Kiri builds and runs the container images, so images exist as an implementation detail, not a user-managed dependency.
- Kiri runs Linux containers. Windows, macOS, and SteamOS guest requests are accepted by the schema but rejected before launch by the current adapter.
- This repository does not bundle commercial ROMs, BIOS files, proprietary keys, or console firmware. Example game sources are homebrew and identified with their licenses.
- URL sources must use HTTPS and include SHA-256. Asset sizes can be bounded with `maxBytes`. Save paths must remain inside the project directory.
- Local player links bind to loopback. The example uses the operator's browser to render the game; it is not remote/Internet game streaming.
- The declared controller map is descriptive. Keyboard controls work in the NES player; actual gamepad behavior must be verified per browser/device. SNES gamepad mapping is supplied by EmulatorJS and the web browser.

## TypeScript SDK and desktop app

The `sdk/` package contains TypeScript manifest/configuration and lifecycle types with a unit-test scaffold. It does not yet share a running host service with the Python CLI. The Electron `desktop/` shell is likewise a scaffold: it displays an unverified contract and disables lifecycle actions until an adapter is connected. Neither is presented as a fully integrated production surface.

## Verification

See `docs/acceptance.md` for evidence expectations. At commit `321e188` the `config` command was executed against both `examples/nes/gamecomposer.yml` and `examples/snes/gamecomposer.yml` and returned normalized JSON without starting a Kiri process — this is the real artifact behind the "Working" status above and the resolution of review finding R5 in [review notes](docs/REVIEW-NOTES.md). No `up` / E2E launch was recorded for this documentation pass. A successful Kiri start plus HTTP 200 for the player, emulator asset, and ROM would prove asset/runtime delivery; it does not prove controller compatibility, audible output, or low-latency remote streaming, which require separate checks on the target host and browser.

## License

The root project is licensed under MIT. Third-party code and assets retain their own licenses; the example-specific notices are in the corresponding folders.
