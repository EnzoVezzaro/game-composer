# Game Composer architecture

**Status:** describes the implemented Python CLI/runtime and example players in this checkout, plus the parts that remain proposed. Implementation claims cite the artifact that proves them; playability, host streams, and control surfaces are explicitly not claimed. Review findings R2 and R5 are resolved here by naming Kiri as a Docker-API-compatible runtime with **no user-managed Docker dependency**, and by describing the CLI that now exists.

## Product boundary

Game Composer provides a versioned declarative manifest and a consistent lifecycle around a project of named services. Each service declares its console, Linux container environment and emulator, game asset, controller mapping, resource limits, saves, network mode, and browser-local output. `depends_on` governs startup and teardown within one host. The implemented manifest is v0.2 (`apiVersion: gamecomposer.dev/v0.2`, `specs/game-compose.schema.json`); the earlier v0.1 design contract lives in `specs/game-compose-v0.1.md` and `docs/GAMECOMPOSER-SPEC.md`.

Three concerns remain separate:

1. **Library and project description:** manifests say what a session needs; they do not provide games or firmware.
2. **Runtime and device access:** the Kiri adapter launches Linux containers and connects permitted host paths.
3. **Streaming transport:** not implemented. The examples render video/audio in the operator's browser through a local loopback HTTP page; there is no encoded remote game stream.

Container support solves only part of item 2. It does not by itself solve graphics acceleration, audio routing, controller discovery, or interactive streaming.

## Implemented components

### Manifest validation and ordering (`gamecomposer/core.py`)

The loader parses YAML/JSON, rejects duplicate YAML keys, validates against the local copy of `specs/game-compose.schema.json` (Draft 2020-12; unknown fields fail closed via `additionalProperties: false`), verifies dependency references and rejects cycles with a stable topological order, and normalizes project-relative paths. All paths must begin with `./`, exist where required, and resolve inside the manifest directory — traversal, symlink escape, absolute paths, and URL credentials are rejected. `config` calls only this path and starts no process. This is the field-level validation that review R7 found missing at review time; it is now implemented.

### Shared API, CLI, SDK, and desktop (`api.py`, `cli.py`, `sdk.py`, `desktop.py`)

- `api.execute(path, action, names)` is the single entry point used by every surface for `config`, `up`, `ps`/`status`, `logs`, `stop`, and `down`.
- `cli.py` is the `gamecompose` / `game-compose` console script declared in `pyproject.toml`, with `--file`/`-f`, `--no-open`, service selection, and exit codes `0`/`1`/`2`.
- `sdk.py` exposes `load_manifest`, `run_project`, and a `RuntimeAdapter` protocol over the same execute path. The separate `sdk/` TypeScript package is still a scaffold with unit tests, not an integrated host service.
- `desktop.py` is a Tk client that delegates to `api.execute`. The Electron shell in `desktop/` is an independent prototype that displays **UNVERIFIED** and disables lifecycle actions.

### Kiri runtime adapter (`gamecomposer/runtime.py`)

The adapter invokes Kiri's own CLI (found on `PATH` or in standard install locations). It:

- fails closed on unsupported requests: only `environment.os: linux` launches; other enum values are schema-valid but rejected before launch; browser outputs require `network.mode: bridge`; gamepads require a browser player; `network.mode` is limited to `bridge`/`none`;
- builds a `gamecomposer-<project>-<service>:local` image from a declared `Dockerfile` build context, or uses a declared image reference;
- downloads HTTPS sources to `<project>/.gamecomposer/cache/<sha256>/<filename>`, verifies the SHA-256, bounds size with `maxBytes` (2 GiB default, 8 GiB cap), rejects non-HTTPS URLs and embedded credentials, and mounts assets read-only;
- creates `storage.saves` / `storage.writable` inside the project and mounts them at `/gamecomposer/saves` and `/gamecomposer/user`;
- launches detached containers with an argument vector (no shell interpolation), labels for project/service/config fingerprint, cpus/memory limits, and a loopback-published port for `browser-local` outputs;
- implements idempotent `up` (unchanged config returns the running URL; changed config requires `down`), `ps`/`status` via inspect, `logs`, and reverse-dependency `stop`/`down` with an active-dependent guard; `down` removes containers but preserves saves/user data.

Launching is an explicit operator action: reading a manifest or opening a project runs no process. `config` prints the normalized plan; `up` prints the resulting service/URL lines. No generic capability-negotiation API or second adapter is implemented.

### Runtime boundary: Kiri, no user-managed Docker dependency

Kiri is a **Docker-API-compatible container runtime**; Game Composer has no user-managed Docker dependency — no Docker daemon, Docker CLI, or Compose file to install. The adapter builds and runs Linux container images through Kiri's CLI. A running `gamecomposer-…:local` image is a Kiri artifact, not a Docker requirement imposed on the operator. This is the wording used across `README.md`, `docs/user-guide.md`, `docs/acceptance.md`, and `docs/roadmap.md` so the documents cannot be read as disagreeing (R2).

Kiri evidence must be stated narrowly: Kiri documents beta USB passthrough, and its USB documentation says continuous isochronous streams used by audio/video devices do not currently pass through. That is a limitation of that USB passthrough path, not proof that all host audio output or every audio backend is impossible. The reviewed documentation does not establish accelerated GPU access, general gamepad support, or browser game-streaming support for this product. See `docs/PLATFORM-MATRIX.md` and `docs/research/project-landscape.md`.

### Example players (`examples/nes/`, `examples/snes/`)

Both examples are small Linux images serving a browser-local player from the Kiri-published loopback port. NES uses JSNES with a locally generated mapper-0 cartridge path (`green.nes`, `make_rom.py`) or the pinned URL source; SNES uses EmulatorJS 4.2.3 with the pinned *Pocket Bugs* ROM. The pages implement keyboard and Gamepad API input and a save/checkpoint endpoint. Controller mappings in the manifest are descriptive; the browser polls `navigator.getGamepads`, so physical gamepad behavior depends on the host/browser and is not proven here. No commercial ROM, BIOS, key, or firmware is bundled; the `license` field is operator-supplied provenance, not a legal determination.

## Proposed components (not implemented)

- **Capability negotiation and a second adapter:** the manifest is runtime-neutral in intent, but only the hard-coded Kiri checks above exist. No advertised capability set or alternate backend is available.
- **Host control service and web UI:** a local agent should own lifecycle state, serialize concurrent UI/CLI operations, and expose a narrowly scoped authenticated API. No such service exists; do not expose the Kiri socket to a browser.
- **Interactive streaming:** a distinct data plane (encoded video/audio, controller input, clocking, latency, reconnects, authentication) is not implemented. The `browser-local` output is a local HTTP page, not remote streaming; a public HTTPS tunnel would not demonstrate low-latency game streaming.
- **Rust core SDK and integrated TypeScript client:** proposed; the shipped `sdk/` package only supplies types and unit tests.

## Session lifecycle

Implemented flow for one `up`:

1. **Read:** load and parse the manifest (no execution).
2. **Validate:** Draft 2020-12 schema, duplicate keys, path containment, dependency references/cycles.
3. **Check:** fail-closed capability checks (Linux guest, image/build, bridge for browser outputs, gamepad player, network mode).
4. **Plan:** `config` prints the normalized document; the CLI opens the loopback URL only after a successful `up`.
5. **Start:** build/reuse image, verify/download assets, create storage dirs, run detached containers in dependency order, inspect for the published URL.
6. **Observe:** `ps`/`status` and `logs` report state and output with actionable errors.
7. **Stop:** `stop`/`down` in reverse dependency order, refuse stranded prerequisites, remove containers on `down`, retain saves/user data.

## Security and trust model

- Manifests, game files, emulator images, and project paths are untrusted input.
- No shell interpolation: executables and arguments are passed as vectors; paths with unsafe characters are rejected.
- Paths must stay inside the project; the runtime socket, home directory, secrets, and arbitrary host paths are not mounted into emulators.
- Sessions are detached and bounded by cpus/memory; network mode is `bridge` or `none`, with browser output published only on loopback.
- URL assets require HTTPS + SHA-256 and are size-bounded; assets are not auto-downloaded at `config` time.
- Launch is explicit; `config` and opening a project start no process.

## Compatibility and evidence

Compatibility is tracked by host OS/architecture, runtime version, image digest, controller, and output mode in `docs/PLATFORM-MATRIX.md`. Distinguish documented support, implemented-and-checked behavior, and a real end-to-end session. Only the last proves the full path. The first architecture gate remains a reproducible vertical slice on a declared host; no completed E2E report exists in this checkout, so playability is not claimed.
