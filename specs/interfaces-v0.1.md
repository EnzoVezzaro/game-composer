# Game Composer interfaces v0.1

**Status:** Proposed. The [manifest contract](game-compose-v0.1.md) defines the input and lifecycle shared by all clients.

## CLI and SDK

The proposed executable is `game-compose`. It discovers `game-compose.yaml` in the current directory or accepts `--file PATH`. `config` prints normalized configuration, `up` reports launch results by service, `ps` reports observed state, `logs` reads service output, and `stop` and `down` apply the lifecycle rules in the manifest contract. Services are selected by their manifest key. Machine-readable responses use `--json` on configuration, status, and mutation commands. Exit codes are 0 for success, 1 for operation failures, and 2 for invalid input or command usage.

The Rust SDK exposes parsing, semantic validation, normalized planning, and lifecycle operations. The adapter contract supports capability probing, create/start, inspect, log retrieval, stop, and remove. Probes describe the current host and selected runtime context. Status and replacement decisions use the effective configuration, including its immutable image reference. Cancellation reports the observed state of outstanding operations so a client can safely reconcile.

Diagnostics include a stable code, message, and applicable service and field path. Initial codes cover invalid manifests, unknown services, dependency cycles, missing assets, unsupported capabilities, runtime failures, and configuration changes that require teardown. Clients should display the message and use the code for branching. The TypeScript SDK provides manifest types and a client for the host API. It shares schema and error semantics with Rust.

## Desktop and web control

The proposed host service owns project registration, runtime credentials, and lifecycle state. The desktop app can register a project chosen by the user and edit its manifest through the host service. The browser sees only registered projects authorized for its session. Both show validation results, effective launch settings, service status, logs, and stop controls.

| Host API operation | Behavior |
|---|---|
| `GET /v1/projects` | List authorized local project IDs and display names. |
| `GET /v1/projects/{project}/services` | Read the observed state of each service. |
| `POST /v1/projects/{project}/plan` | Return a plan and actionable diagnostics without starting a game. |
| `POST /v1/projects/{project}/operations` | Submit an explicit lifecycle action with selected service IDs. Return an operation ID and serialize mutations per project. |
| `GET /v1/operations/{operation}` | Read progress or terminal results, including per-service failures. |
| `GET /v1/projects/{project}/services/{service}/logs` | Read service-labeled logs within that project's access scope. |

Lifecycle requests include the plan revision for `up`. Reject a stale revision so a changed manifest cannot launch under an old preview. Authorize every project and operation request. Bind the local service to loopback by default and enforce authentication and browser origin checks. Keep raw runtime credentials and host device access in the host service.

## Browser play

The browser player is a later capability. Its authenticated media session binds one viewer and controller grant to one authorized game session. The host runs the emulator and captures/encodes video and audio. The client decodes those streams and sends controller events to the host. Release held controls when the client disconnects and revoke its input grant when the session ends. WebRTC is the initial transport candidate. Browser playback and latency have their own acceptance gate.
