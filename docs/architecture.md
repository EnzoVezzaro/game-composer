# Game Composer architecture

**Status:** proposed architecture for the documentation-first foundation. No runtime, CLI, SDK, desktop app, or web application is implemented yet.

## Product boundary

Game Composer should provide a versioned declarative manifest and a consistent lifecycle around a project of named services. Each service declares an emulated console, its OCI environment and emulator, game assets, controller mapping, resource limits, saves, network policy, and outputs. Dependencies govern startup and teardown within one host. The initial manifest contract is [Game Compose v0.1](../specs/game-compose-v0.1.md).

The product has three different concerns that must remain separate:

1. **Library and project description:** manifests and metadata say what a session needs; they do not provide games or firmware.
2. **Runtime and device access:** a backend launches the emulator and connects permitted host resources.
3. **Streaming transport:** a separate service encodes video/audio and carries controller input when the client is remote or browser-based.

OCI container support solves only part of item 2. It does not automatically solve graphics acceleration, audio routing, controller discovery, or interactive streaming.

## Proposed components

### Manifest and schema

The manifest is runtime-neutral. The CLI parses YAML or JSON, validates the declared API version, resolves project-relative paths, and negotiates requested features against a backend's advertised capabilities. Unknown fields fail closed in v0.1. The runtime must reject an unsupported request rather than silently dropping a device, network restriction, or output mode.

The JSON Schema is a structural check, not a security boundary. The implementation must also canonicalize paths and defend against traversal and symlink escapes; inspect resolved image references; validate arguments and resource bounds; and confirm backend support before launch.

### CLI and local session service

The planned CLI owns the user-facing project workflow: `config`, `up`, `ps`, `logs`, `stop`, and `down`. A local session service should own lifecycle state and serialize backend operations so simultaneous UI/CLI requests cannot create conflicting sessions. Exact commands remain proposed until implemented.

Launching is an explicit operator action. Reading a manifest, opening a project, or loading the desktop/web UI must not pull an image, execute a command, or start a game implicitly. Every launch should show the image, resolved file mounts, network policy, device requests, resource limits, and output destinations before execution.

### Runtime adapters

An adapter translates the Game Composer session model into a runtime-specific request and reports a capability set such as `oci.run`, `resource.cpu`, `resource.memory`, `storage.project-relative`, `input.gamepad`, `output.video.local`, `output.audio.local`, `output.video.web-stream`, and `network.isolated`.

Kiri is the first candidate adapter because it provides a Docker Engine API and Compose-compatible workflows. Game Composer should target the Docker-compatible interface where possible and isolate Kiri-specific behavior behind the adapter. Compose compatibility is not proof of gaming-device support.

Known Kiri evidence must be stated narrowly: Kiri documents beta USB passthrough, and its USB documentation says continuous isochronous streams used by audio/video devices do not currently pass through. This is a documented limitation of that USB passthrough path, not proof that all host audio output or every audio backend is impossible. The reviewed documentation does not establish accelerated GPU access, general gamepad support, or browser game-streaming support for this product. Those remain unverified capabilities, not claims that the hardware cannot do them. See the [project landscape](research/project-landscape.md) and [Kiri USB documentation](https://docs.runkiri.com/usb/).

### Emulator and game assets

The emulator image contains the emulator software and its required dependencies. The manifest points to assets already supplied by the operator; v0.1 must not fetch game files from arbitrary URLs. Resolve asset and save paths relative to the project root, mount game inputs read-only where possible, and preserve only declared save/user-data directories on shutdown.

Do not package, redistribute, or imply the right to distribute commercial ROMs, BIOS, console keys, or proprietary firmware. The `license` field is descriptive provenance supplied by the operator, not a legal determination.

### Controls and local outputs

`controls.gamepads` and `controls.mapping` express intent. A backend must map that intent to devices and input events only when it can actually access the requested device. It must not pretend that a manifest mapping has paired a Bluetooth controller or forwarded a USB controller. The first implementation should choose one supported host/controller path and document its measured behavior.

Local video and audio are separate output requirements. A manifest requesting `web-stream` requires an adapter and transport that explicitly support it. Lack of a capability should be reported before launch with the backend and missing capability named.

### Desktop app

The desktop app should be a user-facing shell over the same local service and manifest/schema used by the CLI. Initial scope: create/open a project, edit or inspect its manifest, show validation and capability results, explicitly start/stop a session, view logs, and show detected controls. The desktop app must not implement a second independent lifecycle or schema.

### Web app and streaming

The web UI can manage projects and display session status, but a web page alone cannot execute a local emulator. A local agent/service must own host execution and expose a narrowly scoped, authenticated API to the browser UI. Do not expose the Docker/Kiri socket to the browser or public internet.

Interactive streaming is a distinct data plane from the management/control plane. The control plane can use ordinary authenticated HTTPS/WebSocket requests for configuration and status. A real game-stream data plane must be selected and tested for encoded video, audio, controller input, latency, reconnect behavior, and access control. Kiri Share is documented as a public HTTPS tunnel for a local port; its existence does not demonstrate low-latency game streaming, so it is not a substitute for this design. [Kiri Share docs](https://docs.runkiri.com/share/)

## Session lifecycle

The intended lifecycle is:

1. **Read:** load a project and identify its root without executing it.
2. **Validate:** check schema version, fields, asset paths, image references, resource values, and security policy.
3. **Negotiate:** query the selected backend and compare the requested session with advertised capabilities.
4. **Preview:** show a human-readable plan of the exact mounts, devices, resources, network settings, image, and outputs.
5. **Start:** launch only after an explicit user command/action; retain an auditable session record.
6. **Observe:** report status and logs with actionable errors and no silent fallback.
7. **Stop:** stop services in reverse dependency order. Remove ephemeral resources on `down` and retain declared saves and user data.

## Security and trust model

- Treat manifests, game files, emulator images, and project paths as untrusted input.
- Never construct a shell command by interpolating manifest values; pass an executable and argument vector.
- Never mount the runtime socket, a home directory, secrets, or arbitrary host paths into an emulator by default.
- Keep sessions unprivileged, isolated from the network by default, and bounded by CPU/memory/process limits.
- Require explicit, adapter-enforced destination rules before enabling network access.
- Do not offer public sharing without authentication, an explicit exposure step, and a clear view of who can connect.
- Do not auto-download game assets or firmware.
- Surface the effective runtime configuration so users can verify what was launched.

## Compatibility and evidence

Compatibility should be recorded as a matrix by host OS/architecture, runtime and version, emulator image and digest, GPU path, audio path, controller model/transport, and output mode. Distinguish documentary support, unit-level adapter behavior, and a real end-to-end session on the target host. Only the last category proves the full path.

The first architecture decision gate is a reproducible vertical slice on a declared host. If Kiri cannot provide a required capability, Game Composer should report that incompatibility and evaluate another adapter instead of weakening the manifest's promise.
