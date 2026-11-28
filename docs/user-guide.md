# Game Composer user guide

This guide explains how to write a `gamecomposer.yml` manifest and drive its lifecycle with the **implemented** `gamecompose` CLI. Use the manifests in this repository (`gamecomposer.yml`, `examples/nes/gamecomposer.yml`, `examples/snes/gamecomposer.yml`) as the working reference; they are validated by the CLI itself.

> **Evidence boundary.** Commands, flags, validation, download/checksum handling, and lifecycle behavior below are implemented in `gamecomposer/` and were checked locally during closeout (`gamecompose --help` plus `config` on all three manifests). A successful launch or `ps` line is **not** proof of playability: rendered frames, audible audio, controller response, and latency require the E2E evidence in `docs/acceptance.md`. Items that are descriptive or still unverified are labelled as such rather than presented as facts. The design contract for the earlier `version: 1` draft is `docs/GAMECOMPOSER-SPEC.md`; the CLI validates the v0.2 schema in `specs/game-compose.schema.json`.

## 1. Before you start

| Item | What is actually required |
| --- | --- |
| Host OS | macOS or Linux with a working Kiri install. The schema accepts `linux`, `windows`, `macos`, and `steamos` as `environment.os` values, but the **runtime adapter launches Linux container guests only**; the other values fail preflight before launch. Host-level Kiri support per OS is in `docs/PLATFORM-MATRIX.md` (locally evidenced on macOS; vendor-documented on Windows/Linux; UNKNOWN on SteamOS). |
| Kiri runtime | Installed and running, discoverable as `kiri` on `PATH` or in the standard install locations. Read-only `kiri version` / `kiri ps` are used for diagnosis. Kiri must be able to build an image from a `Dockerfile`. |
| Python | 3.10+. Install with `python -m pip install -e .`, which provides the `gamecompose` (and `game-compose`) entry points and installs PyYAML and `jsonschema`. |
| Browser | A current browser with JavaScript/WebGL for the local player page. The SNES example additionally needs access to `cdn.emulatorjs.org` at play time. |
| Assets | HTTPS URLs with SHA-256 digests (both shipped examples), or project-relative local paths. URL assets are fetched and verified before launch; local paths must stay inside the project directory. |

**Kiri, not Docker:** Game Composer has **no user-managed Docker dependency**. Kiri is a Docker-API-compatible container runtime; its CLI builds and runs the Linux container images defined by the examples. There is no Docker daemon, Docker CLI, or Compose file for the operator to install or manage. A running `gamecomposer-…:local` image is a Kiri artifact, not a Docker requirement imposed on the user.

## 2. The `gamecomposer.yml` manifest

The implemented schema is `apiVersion: gamecomposer.dev/v0.2`: a single `runtime.engine: kiri` and one or more named `services`. Unknown fields fail validation (`additionalProperties: false`). The root project manifest is reproduced below (condensed formatting); it is the file `gamecompose config` reads by default.

```yaml
apiVersion: gamecomposer.dev/v0.2
name: color-arcade
runtime:
  engine: kiri

services:
  nes:
    console:            { platform: nes, model: NES-compatible }
    environment:
      os: linux
      distribution: alpine
      build: ./examples/nes/image          # Dockerfile context; exclusive with image
      command: ["/usr/bin/env"]
      args: []
      workingDir: /gamecomposer
      env: {}
    emulator:
      source:                              # either { path } or { url, sha256[, maxBytes] }
        url: https://unpkg.com/jsnes@2.1.0/dist/jsnes.min.js
        sha256: 84946f0dae4bcf3b2dfebe84ad3bfeb1dbcb413bd9b1a69e1f45910a95fd7b41
        maxBytes: 1048576
      executable: /usr/local/bin/python
      args: ["/opt/player/serve.py", "{game}"]
    game:
      title: 8-Bit Table Tennis
      platform: nes
      source:
        url: https://github.com/mike42/8bit-table-tennis/releases/download/v1.0/table_tennis_v1.0.nes
        sha256: 05122457672f95fcf2ee518c3f37e506617725c2d031100b1b1c8b7785068ea3
        maxBytes: 1048576
    controls:
      gamepads: 1
      mapping: { a: south, b: east, start: start, select: back, dpad: dpad }
    resources:          { cpus: 1, memory: 256MiB }
    storage:
      saves: ./examples/nes/data/saves
      writable: ./examples/nes/data/user
    network:            { mode: bridge }
    outputs:            { video: browser-local, audio: browser-local, port: 8080 }
    lifecycle:          { restart: never, stopGraceSeconds: 3 }
```

### Field reference

| Field | Meaning / behavior | Status |
| --- | --- | --- |
| `apiVersion` | Must be `gamecomposer.dev/v0.2`. | Schema-validated |
| `name` | Project name; constrained to a short safe character set. | Schema-validated |
| `runtime.engine` | Must be `kiri`. | Schema-validated |
| `services.<name>` | Named session; 1–64 services. Select by this key on the CLI. | Schema-validated |
| `depends_on` | Optional list of service keys; start order is topological and selections include transitive dependencies; cycles are rejected. | Implemented in `core.order()` |
| `console.platform` / `.model` | Console label (e.g. `nes`, `snes`). | Descriptive / schema-validated |
| `environment.os` | `linux`, `windows`, `macos`, or `steamos`. Only `linux` launches; others fail preflight. | Enforced at launch |
| `environment.image` **or** `environment.build` | Prebuilt image ref **or** a project-relative directory containing a `Dockerfile`. Exactly one is required; `build` images are named `gamecomposer-<project>-<service>:local`. | Enforced at launch |
| `environment.command` / `.args` / `.workingDir` / `.env` | Executable prefix, arguments, workdir, and environment passed to the container. | Enforced at launch |
| `emulator.source`, `game.source` | One of: `{ path: ./… }` (must exist, stay inside project) **or** `{ url: https://…, sha256: <64 hex>, maxBytes?: <int> }`. | Schema-validated; verified at launch |
| `emulator.executable` / `.args` | Program and argument vector; `{game}` and `{emulator}` are substituted with the in-container asset paths. | Enforced at launch |
| `game.title` / `.platform` | Display title and console tag. | Descriptive |
| `controls.gamepads` / `.mapping` | Declared controller count and logical button mapping. | Descriptive; browser-side input is implemented in the example player, but physical gamepad behavior must be verified per device |
| `resources.cpus` / `.memory` | CPU limit and memory string (e.g. `256MiB`) passed to Kiri `run`. | Enforced at launch |
| `storage.saves` / `.writable` | Project-relative directories mounted at `/gamecomposer/saves` and `/gamecomposer/user`; created if absent, preserved on `down`. | Enforced at launch |
| `network.mode` | `bridge` or `none`. `browser-local` outputs require `bridge`; other modes fail preflight. | Enforced at launch |
| `outputs.video` / `.audio` / `.port` | `browser-local` publishes a loopback port for the local player page; `none` publishes nothing. | Enforced at launch |
| `lifecycle.restart` / `.stopGraceSeconds` | Restart policy label and graceful-stop timeout. | Implemented |

`config` prints the normalized document (paths rewritten to `./…`), rejects duplicate YAML keys, rejects invalid fields, verifies dependencies and rejects cycles, and starts **no** processes.

### Sources: local path vs HTTPS URL

- **Local path:** `source: { path: ./… }`. The path must begin with `./`, exist, and resolve inside the manifest's directory. A missing or escaping path is an error. The original 8-bit title is available as a local mapper-0 cartridge at `examples/nes/green.nes`, generated by `examples/nes/make_rom.py`; the shipped NES manifest currently uses the URL source instead.
- **HTTPS URL:** `source: { url: https://…, sha256: <64 hex chars>, maxBytes?: <int> }`. On `up`, the asset is downloaded to `.gamecomposer/cache/<sha256>/<filename>` in the project directory, hashed, and compared to the declared digest. A mismatch aborts launch; a matching cached copy is reused. `maxBytes` (default 2 GiB, hard cap 8 GiB) bounds the download. Credentials in the URL and non-HTTPS schemes are rejected.

## 3. Lifecycle with `gamecompose`

Run from the directory containing `gamecomposer.yml`, or pass `--file`/`-f` for another manifest. `--no-open` suppresses the automatic browser open after `up`.

```text
gamecompose [--file MANIFEST] [--no-open] config
gamecompose [--file MANIFEST] up [SERVICE ...]
gamecompose [--file MANIFEST] ps|status|logs|stop|down [SERVICE ...]
```

| Command | Implemented behavior |
| --- | --- |
| `config` | Parse, schema-validate, normalize paths, check dependencies and cycles, print JSON. No process is started. |
| `up [SERVICE …]` | Validate; fail closed on unsupported capabilities (non-Linux guest, missing image/build, non-bridge browser outputs, gamepads without a browser player); build the image if declared; download and verify URL assets; create save/writable dirs; start detached Kiri containers in dependency order; print `service: started <loopback URL>`. A container with an unchanged config that is already running is a no-op; a changed config requires `down` first. Adds transitive dependencies of selected services. By default the CLI opens the first loopback URL in a browser. |
| `ps` / `status` | Inspect each selected service and print `service: running <URL>`, a state, or `service: absent`. Read-only. |
| `logs [SERVICE …]` | Print Kiri container logs, labelled by service. |
| `stop [SERVICE …]` | Stop services in reverse dependency order. Refuses to stop a service while an active dependent outside the selection remains. |
| `down [SERVICE …]` | Stop and remove the selected containers. Save and user-data directories are preserved for a later `up`. |

Exit codes: `0` on success, `2` for invalid input/validation errors, `1` for runtime/IO failures. Errors are written to stderr.

Loopback URLs are of the form `http://127.0.0.1:<host-port>/`. They are local, not remotely reachable; remote/browser streaming is not implemented.

## 4. Worked examples

### NES — default project (JSNES)

From the repository root, after `pip install -e .`:

```sh
gamecompose config
gamecompose up
gamecompose ps
gamecompose logs nes
gamecompose down
```

This uses the root `gamecomposer.yml`: the JSNES emulator is fetched from `unpkg`, the *8-Bit Table Tennis* cartridge from the publisher's release, and a small Alpine + Python image under `examples/nes/image/` serves `/`, `/jsnes.js`, `/rom`, `/license`, and a `/checkpoint` save endpoint. Keyboard controls are handled in the page; the page also polls the Gamepad API when a controller is connected. The controller mapping in the manifest is descriptive and does not itself pair or forward a physical controller.

`examples/nes/gamecomposer.yml` is the same project with paths relative to its own directory (`./image`, `./data/…`); run it with `gamecompose --file examples/nes/gamecomposer.yml up`.

### SNES — EmulatorJS / Pocket Bugs

```sh
gamecompose --file examples/snes/gamecomposer.yml config
gamecompose --file examples/snes/gamecomposer.yml up
```

The manifest pins EmulatorJS 4.2.3's `loader.js` and the MIT/CC0 *Pocket Bugs* homebrew ROM by URL and SHA-256. The returned player URL binds to `127.0.0.1`; the page loads its SNES core and WebAssembly from `cdn.emulatorjs.org`, so the **browser** needs internet access to that CDN even though Game Composer itself only serves local files. See `examples/snes/README.md` for attribution and rights notes. No commercial ROM, BIOS, key, or firmware is bundled.

Both examples were validated with `config` during closeout. Launch orchestration has been exercised (Kiri images/containers named `gamecomposer-<id>-*:local` and `gc-<id>-*` were observed with loopback port mappings), but no completed E2E report proves rendered frames, audio, or controller response for either title.

## 5. Troubleshooting

| Symptom | What to check |
| --- | --- |
| `gamecompose` not found | Run `python -m pip install -e .` in the repo; the entry point is declared in `pyproject.toml`. |
| Manifest validation failed | Read the field path in the error; all fields are strict for `apiVersion: gamecomposer.dev/v0.2`, and paths must start with `./` and stay inside the project. |
| `Kiri CLI is required` | Install/start Kiri and ensure `kiri` is on `PATH` (or a standard install location). Verify with `kiri version` and `kiri ps`. |
| `requests … guest OS` / capability error | Only Linux container guests are supported. `windows`, `macos`, and `steamos` are schema-valid but fail preflight. |
| `needs network.mode: bridge` | A `browser-local` output requires `network.mode: bridge`. |
| `sha256 mismatch` | The downloaded file does not match the manifest digest; check the URL and digest. The mismatched download is discarded. |
| `service has changed configuration; run down before up` | A running container has a different config fingerprint. Run `gamecompose down [SERVICE]` first. |
| `cannot stop selected services while active dependents remain` | Stop/down the dependent services first, or include them in the selection. |
| `started without a published player URL` | The container started but no loopback port was published; the error includes the last 2000 characters of Kiri logs. Check `network.mode` and the image's player server. |
| Blank player page | Confirm the browser can reach the pinned CDN (SNES) and that the page was opened from the printed loopback URL. This is a player/browser issue, not proof of a launch failure. |

## 6. Verification status and limits

- **Implemented and locally checked:** CLI entry points and `--help`; `config` on all three shipped manifests; strict v0.2 schema validation; project-relative path and dependency checks; Kiri CLI discovery.
- **Implemented in source, not proven playable here:** image build, verified HTTPS download/cache, read-only bind mounts, cpus/memory limits, loopback port publishing, idempotent `up`, dependency-safe `stop`/`down`, and the browser players in the example images.
- **Not evidenced:** rendered frames, audible audio, physical gamepad behavior, reconnect/latency, host support on Windows/Linux/SteamOS, remote/browser streaming, and integration with the separate `sdk/` TypeScript scaffold or the Electron `desktop/` prototype. See `docs/acceptance.md` for the E2E bar and `docs/REVIEW-NOTES.md` for the review findings these updates address (R2, R5).
