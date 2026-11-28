# Game Composer Manifest & Lifecycle Specification (`gamecomposer.yml`)

**Status:** Normative contract for the manifest schema and the `up` / `status` / `down` lifecycle. **Contract-ready / unverified.**

> This document specifies interfaces, not their implementation. Nothing here asserts that any emulator/game pair is playable, that a given host OS is supported, or that a CLI flag exists. Facts not established by a reviewed artifact are marked **UNKNOWN**. Playability requires real launch → input → display E2E (`tests/e2e-strategy/STRATEGY.md`; `docs/PLAYER-UX.md` §10). No such evidence is recorded here, so no playability claim is made.

---

## 1. Scope, authority, and non-goals

### 1.1 In scope

- The file format and field schema of `gamecomposer.yml`.
- Where the emulator and game come from (**local path** or **URL**) and how sources are validated.
- The `config`, `resources`, and `controls` sections at the manifest level.
- The `up`, `status`, and `down` lifecycle contract, including its SDK surface.
- The runtime boundary: **Kiri** is the runtime; **Docker is not required**.

### 1.2 Out of scope (owned elsewhere)

| Area | Owner / document |
| --- | --- |
| Per-OS Kiri compatibility and proof commands | `docs/PLATFORM-MATRIX.md` |
| Browser/gamepad player states, input actions, status events, errors | `docs/PLAYER-UX.md` |
| SDK implementation, CLI implementation, runtime internals | `sdk/`, CLI/runtime owners |
| E2E harness, fixtures, and pass/fail records | `tests/e2e-strategy/` |
| User-facing quickstart and troubleshooting | `README.md`, `docs/user-guide.md` |

### 1.3 Authority

This document is the **normative schema** for `gamecomposer.yml`; `README.md` and `docs/user-guide.md` examples defer to it. Other documents own their own contracts and are not overridden here.

### 1.4 Conformance language

**MUST**, **MUST NOT**, **SHOULD**, **SHOULD NOT**, and **MAY** follow RFC 2119.

### 1.5 Status labels used in this document

| Label | Meaning |
| --- | --- |
| `SPECIFIED` | Normative rule declared by this document. This is a target contract; implementation and verification may be pending. |
| `EVIDENCED` | Backed by an artifact that was reviewed while authoring this spec (cited in text). |
| `ACCEPTANCE TARGET` | Required by item 159's acceptance criteria; exact names and values fixed here. |
| `ILLUSTRATIVE` | Example value only; **not** normative and **not** evidence of support. |
| `UNKNOWN` | Not established by any reviewed artifact. Must not be assumed or advertised as fact. |

A rule marked `SPECIFIED` is a decision of this spec, **not** a claim that code implements it. Section 8 records what is actually evidenced.

---

## 2. Runtime boundary: Kiri, no Docker

1. The runtime for Game Composer is **Kiri**. `SPECIFIED` / `ACCEPTANCE TARGET`.
2. Game Composer **MUST NOT** require the user to install, configure, or run Docker: no Docker daemon dependency, no Docker CLI requirement, no Compose file, and no user-managed Docker images are part of this contract. `SPECIFIED`.
3. Kiri's internals are out of scope. `docs/PLATFORM-MATRIX.md` reports that Kiri exposes a Docker-API-compatible engine (local evidence on macOS; vendor evidence elsewhere). That is a fact **about Kiri**, not a Docker dependency of Game Composer. Whether the implementation builds images, pulls images, or uses mounts to supply the emulator and game is `UNKNOWN`.
4. `environment.os` (§4.2) expresses what the manifest asks for. Whether it selects a guest image, triggers a host compatibility check, or selects a configuration profile is `UNKNOWN`.
5. Kiri install commands, minimum version, and per-OS support are in `docs/PLATFORM-MATRIX.md` and are **not** restated or guaranteed here. In particular, SteamOS support is `UNKNOWN` in that matrix.

---

## 3. The manifest file

| Property | Rule | Status |
| --- | --- | --- |
| Filename | `gamecomposer.yml` is the canonical manifest name. | `SPECIFIED` |
| Default discovery | From the project/working directory. Exact discovery rules (ancestor search, alternate names, explicit override) are `UNKNOWN`. The SDK exposes an explicit `configPath` option (`sdk/src/lifecycle.ts`). | `SPECIFIED` / `UNKNOWN` |
| Root structure | A YAML **mapping**. Sequences and scalars at the root are invalid. | `EVIDENCED` (`sdk/src/config.ts` `parseConfig`) |
| Duplicate keys | Must be rejected. | `EVIDENCED` (`parseDocument(..., { uniqueKeys: true })`) |
| Parse errors | Must be reported with a source name for diagnosis. | `EVIDENCED` (`ConfigParseError`, default source `gamecomposer.yml`) |
| Unknown keys | The SDK parser preserves them for forward compatibility; whether a schema validator rejects, warns on, or ignores them is `UNKNOWN`. | `UNKNOWN` |
| Version | `version: 1` identifies this schema version. Whether the CLI treats other values as errors is `UNKNOWN`. | `SPECIFIED` / `UNKNOWN` |

The SDK parser is deliberately schema-agnostic: `parseConfig` returns a frozen `Record<string, unknown>` and enforces only YAML-level rules. **All field-level validation in §4 is a contract for a validator that has not been identified in the reviewed worktrees.** `UNKNOWN` who owns it.

---

## 4. Schema reference

### 4.1 Top-level fields

| Field | Type | Required | Status | Meaning |
| --- | --- | --- | --- | --- |
| `version` | integer | yes | `SPECIFIED` | Manifest format version. This spec defines version `1`. |
| `name` | string | yes | `SPECIFIED` | Human-readable name for the setup. |
| `environment` | mapping | yes | `ACCEPTANCE TARGET` | Target OS/environment (§4.2). |
| `emulator` | mapping | yes | `ACCEPTANCE TARGET` | Emulator to run (§4.4). |
| `game` | mapping | yes | `ACCEPTANCE TARGET` | Game to load (§4.5). |
| `config` | mapping | no | `ACCEPTANCE TARGET` | Emulator/runtime settings (§4.6). |
| `resources` | mapping | no | `ACCEPTANCE TARGET` | Sandbox budget (§4.7). |
| `controls` | mapping | no | `ACCEPTANCE TARGET` | Keyboard/gamepad mappings (§4.8). |

### 4.2 `environment`

| Field | Type | Required | Status | Meaning |
| --- | --- | --- | --- | --- |
| `environment.os` | enum: `windows`, `macos`, `linux`, `steamos` | yes | `ACCEPTANCE TARGET` | Target operating system/environment. |

- Acceptance is the **declaration** of these four values; actual host support is `docs/PLATFORM-MATRIX.md`'s business and ranges from locally evidenced to `UNKNOWN`. `SPECIFIED`.
- Whether values outside this enum are permitted, and whether additional keys (version, architecture, display backend, locale) are accepted, are `UNKNOWN`.

### 4.3 Source object (shared by `emulator` and `game`)

Both emulator and game use the same source shape: `path` (local) **or** `url` (remote).

| Field | Type | Required | Status | Meaning |
| --- | --- | --- | --- | --- |
| `source.type` | enum: `path`, `url` | yes | `ACCEPTANCE TARGET` | Selects the source kind. |
| `source.path` | string | iff `type: path` | `SPECIFIED` | Local path to the emulator artifact or game artifact. |
| `source.url` | string (URI) | iff `type: url` | `SPECIFIED` | Downloadable artifact URL. |

Rules:

1. Exactly one of `path` or `url` MUST be present, and it MUST match `type`. A missing, extra, or mismatched member is invalid. `SPECIFIED` (validator not yet identified).
2. Relative `path` values are resolved against the **manifest's directory**. `SPECIFIED` here; the examples in `README.md` and `docs/user-guide.md` assume this, but implementation confirmation is `UNKNOWN`.
3. A `url` MUST be an absolute URI. Allowed schemes, HTTP auth headers, redirect policy, download destination, caching, and checksum verification are `UNKNOWN`. (`docs/PLAYER-UX.md` §5.1 defines an optional *descriptor* field `bundle.checksum`; a manifest-level checksum field name is `UNKNOWN`.)
4. Artifact formats, archive extraction, and when fetching happens (at `up` vs. at player launch) are `UNKNOWN`.
5. Mixing source kinds (local emulator + URL game, or the reverse) is expected to be valid; it has not been executed. `UNKNOWN`.

### 4.4 `emulator`

| Field | Type | Required | Status | Meaning |
| --- | --- | --- | --- | --- |
| `emulator.name` | string | yes | `SPECIFIED` | Label for the emulator. |
| `emulator.source` | source object (§4.3) | yes | `ACCEPTANCE TARGET` | Where the emulator comes from. |

Additional keys such as a core id, version, launch arguments, or entry point are **not defined here** and are `UNKNOWN`. The relationship between `emulator.name` / `emulator.source` and the player descriptor fields `emulator.coreId` / `emulator.coreVersion` (`docs/PLAYER-UX.md` §5.1) is `UNKNOWN` (see §6).

### 4.5 `game`

| Field | Type | Required | Status | Meaning |
| --- | --- | --- | --- | --- |
| `game.name` | string | yes | `SPECIFIED` | Label / display title for the game. |
| `game.source` | source object (§4.3) | yes | `ACCEPTANCE TARGET` | Where the game comes from. |

A game version, platform/system tag, and identity field are **not defined here** and are `UNKNOWN`.

### 4.6 `config`

- `config` is an **open mapping** of settings handed to the emulator/runtime. `SPECIFIED` (container), `UNKNOWN` (contents).
- No individual key is normative in this version. `fullscreen: true` in the companion docs is `ILLUSTRATIVE` only.
- Whether keys are validated, passed through verbatim, or mapped to emulator-specific flags is `UNKNOWN`. The SDK parser preserves unknown keys; it does not interpret them.
- Which layer consumes `config` (emulator, runtime, or both) is `UNKNOWN`.

### 4.7 `resources`

- `resources` is an **open mapping** expressing the sandbox budget. `SPECIFIED` (container), `UNKNOWN` (contents).
- `cpu` and `memory_mb` in the companion docs are `ILLUSTRATIVE`; their units, defaults, minimums, maximums, and enforcement are `UNKNOWN`.
- Storage, GPU, port/Network allocation, and timeouts are `UNKNOWN`.

### 4.8 `controls`

- `controls` is an **optional mapping** describing keyboard and gamepad input at the manifest level. `ACCEPTANCE TARGET` (section), `UNKNOWN` (accepted keys and values).
- Example keys such as `controls.keyboard.start: Enter` and `controls.gamepad.enabled: true` are `ILLUSTRATIVE`; they are **not** an accepted key list.
- `docs/PLAYER-UX.md` §6.1 defines a fixed set of **logical actions** for the *player input channel* (`Start`, `DPadUp`, `FaceSouth`, `AxisLeftX`, …). Whether manifest `controls` uses those exact names, a different vocabulary, or is merely informational is `UNKNOWN`. This spec does not assert equivalence.

### 4.9 Canonical example

Field names below are normative per §4.1–§4.5; the values are `ILLUSTRATIVE` and were not launched.

```yaml
version: 1
name: my-local-setup

environment:
  os: linux                 # windows | macos | linux | steamos

emulator:
  name: retroarch
  source:
    type: path              # path | url
    path: ./bin/retroarch

game:
  name: my-game
  source:
    type: url               # path | url
    url: https://example.com/games/my-game.zip

config:
  fullscreen: true          # illustrative, not a supported-key claim

resources:
  cpu: 2                    # illustrative, units/limits UNKNOWN
  memory_mb: 2048           # illustrative, units/limits UNKNOWN

controls:
  keyboard:
    start: Enter            # illustrative, accepted names UNKNOWN
  gamepad:
    enabled: true           # illustrative
```

### 4.10 Validation rules

| # | Rule | Status |
| --- | --- | --- |
| V1 | Root is a YAML mapping. | `EVIDENCED` (`sdk/src/config.ts`) |
| V2 | Duplicate keys are rejected. | `EVIDENCED` (`uniqueKeys: true`) |
| V3 | Required top-level fields exist with the types in §4.1. | `SPECIFIED`; validator `UNKNOWN` |
| V4 | `environment.os` is one of the four accepted values. | `SPECIFIED`; validator `UNKNOWN` |
| V5 | Each source obeys §4.3 rule 1 (exactly one matching member). | `SPECIFIED`; validator `UNKNOWN` |
| V6 | `version` equals `1` for this schema. | `SPECIFIED`; enforcement `UNKNOWN` |
| V7 | Unknown-key policy and validation timing (parse time vs. `up`) are `UNKNOWN`. | `UNKNOWN` |

---

## 5. Lifecycle contract: `up`, `status`, `down`

### 5.1 Surfaces

| Surface | Operation mapping | Status |
| --- | --- | --- |
| CLI | `gamecompose up`, `gamecompose status`, `gamecompose down` | `ACCEPTANCE TARGET` (names used in `README.md` / `docs/user-guide.md`); flags and output `UNKNOWN` |
| SDK | `GameComposerClient.up()`, `.status()`, `.down()` → `LifecycleTransport.invoke({ operation, projectDirectory?, configPath?, signal? })` | `EVIDENCED` (`sdk/src/lifecycle.ts`) |

The SDK fixes the operation names but **not** the result shapes: `LifecycleTransport.invoke<Result>` is generic and `GameComposerClient` methods return whatever the adapter supplies. Therefore the exact `status` payload, CLI stdout format, JSON support, and exit codes are `UNKNOWN`. `EVIDENCED` (SDK boundary) / `UNKNOWN` (results).

### 5.2 Operations

| Operation | Target behavior | Status |
| --- | --- | --- |
| `up` | Read and validate the manifest, provision the Kiri sandbox, make the configured emulator and game available, and start the session. | `ACCEPTANCE TARGET`; unverified |
| `status` | Report whether a session for this manifest exists, its state, and which manifest it came from. `status` `SHOULD` be read-only. | `ACCEPTANCE TARGET`; unverified |
| `down` | Stop the session and release its resources. | `ACCEPTANCE TARGET`; unverified |

Notes:

1. `status` MUST NOT be interpreted as proof that a game launched, accepted input, or displayed frames. That requires the E2E gate in §8. `SPECIFIED`.
2. This spec does **not** fix a CLI-level status enum. The minimum normative requirement is that `status` distinguish: no session, in-progress provisioning, running, and failure. Exact identifiers and their relationship to the player states in `docs/PLAYER-UX.md` §5.2 are `UNKNOWN`.
3. Session correlation: the SDK request has no session identifier (`sdk/src/lifecycle.ts`); the player descriptor requires `sessionId` (`docs/PLAYER-UX.md` §5.1). How a session is minted and correlated across CLI, SDK, runtime, and player is `UNKNOWN`.
4. Cancellation: the SDK forwards an optional `AbortSignal`; whether the adapter honours it and what partial state remains is `UNKNOWN`.

### 5.3 Preconditions, idempotency, and failure behavior

All items in this subsection are `UNKNOWN` unless marked otherwise:

- `up` when a session already exists (idempotent, no-op, error, or replace) — `UNKNOWN`.
- `down` when no session exists — `UNKNOWN`.
- Whether `down` preserves guest state for a later `up`, and whether it deletes downloaded artifacts — `UNKNOWN`.
- Concurrent `up`/`down`/`status` calls and locking — `UNKNOWN`.
- Timeouts, retries, exit codes, stdout/stderr schema, log locations, and detach/foreground behavior — `UNKNOWN`.
- Ordering guarantee: callers `SHOULD` run `status`/`down` against the same manifest that was passed to `up`; the SDK exposes `projectDirectory` and `configPath` for this purpose. `SPECIFIED` (recommendation); enforcement `UNKNOWN`.

---

## 6. Relationship to the player launch descriptor

`docs/PLAYER-UX.md` §5.1 defines a **launch descriptor** consumed by the browser player (`sessionId`, `game.id` / `title` / `version`, `emulator.coreId` / `coreVersion` / `platform`, `bundle.url` / `checksum` / `sizeBytes`, `inputProfile`). That descriptor is **not** `gamecomposer.yml`, and this spec does not rename manifest fields to match it.

| Descriptor concept | Present in `gamecomposer.yml`? | Notes / status |
| --- | --- | --- |
| `sessionId` | No | Minted elsewhere; `UNKNOWN` where and how. |
| `game.title` | Approx. `game.name` | Mapping is `UNKNOWN`, not asserted. |
| `game.id`, `game.version` | No | `UNKNOWN`. |
| `emulator.coreId`, `coreVersion`, `platform` | Approx. `emulator.name` | Mapping is `UNKNOWN`; no core id in this schema. |
| `bundle.url` | Approx. `game.source.url` or resolved `game.source.path` | Descriptor uses a URL; local-path handling is `UNKNOWN`. |
| `bundle.checksum`, `bundle.sizeBytes` | No | Manifest-level equivalents `UNKNOWN`. |
| `inputProfile` | No | Relation to `controls` `UNKNOWN`. |

The transform from a validated manifest (+ generated artifacts) into a descriptor is owned by the host/runtime, not by this document. `UNKNOWN`. This is the answer to the schema open question in `docs/PLAYER-UX.md` §11 item 1: the two field sets are distinct artifacts; reconciliation requires the host/runtime owner to define the mapping.

---

## 7. Review of parallel artifacts

This section records the review component of this task; no other artifact was edited.

- **`README.md` / `docs/user-guide.md`** (docs worker): all manifest section names and source/lifecycle terminology agree with this spec's canonical example, and both explicitly defer schema authority here. No conflict found. Their CLI flags, config keys, resource units, and control names are correctly marked `UNKNOWN`.
- **`sdk/src/config.ts`, `sdk/src/lifecycle.ts`** (SDK worker): root-mapping and unique-key rules are implemented; `ConfigParseError` carries a source name. `up`/`down`/`status` names match §5. The SDK is intentionally schema-agnostic (`Record<string, unknown>`) and leaves result shapes to the adapter — consistent with the `UNKNOWN`s above. No change needed; field-level validation is a gap, not a contradiction.
- **`docs/PLATFORM-MATRIX.md`** (platform worker): supplies the Kiri/OS evidence and the "no playability claim" boundary. It describes Kiri as Docker-API-compatible, which is compatible with §2's "no Docker dependency" rule; the wording distinction matters.
- **`docs/PLAYER-UX.md`** (player UX worker): descriptor field names differ from manifest field names by design; §6 flags the unmapped fields rather than inventing a bridge.
- **`tests/e2e-strategy/STRATEGY.md`** (E2E worker): defines launch/input/display evidence gates. No pass record was found for any emulator/game pair.
- **Finding:** no schema validator and no `gamecompose` CLI implementation were present in the reviewed worktrees. Every runtime behavior in §4–§5 remains a target contract, not a demonstrated one.

---

## 8. Verification status and proof obligations

| Claim | Evidence | Status |
| --- | --- | --- |
| YAML root mapping + unique keys enforced | `sdk/src/config.ts` | `EVIDENCED` |
| `up`/`status`/`down` SDK facade | `sdk/src/lifecycle.ts` and its 3/3 tests | `EVIDENCED` |
| Kiri runs on macOS host | `docs/PLATFORM-MATRIX.md` local evidence (`kiri version`, `kiri boot`, `kiri ps`) | `EVIDENCED` for Kiri, **not** for playability |
| Kiri on Windows/Linux | `docs/PLATFORM-MATRIX.md` vendor evidence | Vendor-documented; proof commands not run here |
| Kiri on SteamOS | none | `UNKNOWN` |
| Manifest validation beyond YAML parsing | none found | `UNKNOWN` |
| `gamecompose up/status/down` actual output, flags, exit codes | no CLI implementation reviewed | `UNKNOWN` |
| Emulator/game launch, input, display for any manifest | no E2E pass record | `UNKNOWN` — **playability not claimed** |

What would resolve the `UNKNOWN`s: a validator with tests for V3–V7; a CLI implementation with documented flags/output/exit codes; the host/runtime owner's manifest→descriptor mapping; `kiri version` + `kiri ps` runs on real Windows/Linux/SteamOS hosts; and the seven E2E scenarios in `docs/PLAYER-UX.md` §10.1 with artifacts recorded per `tests/e2e-strategy/REPORT_TEMPLATE.md`.

---

## 9. Open questions / cross-owner dependencies

| # | Question | Owner |
| --- | --- | --- |
| Q1 | Exact CLI flags, output format, JSON support, exit codes, and detach behavior for `up`/`status`/`down`. | CLI owner |
| Q2 | Who implements field-level validation (V3–V7), and where in the lifecycle it runs. | CLI / runtime owner |
| Q3 | Supported `config` keys and their emulator/runtime mapping. | Runtime owner |
| Q4 | `resources` units, defaults, caps, and whether Kiri enforces them. | Runtime owner |
| Q5 | Whether manifest `controls` uses PLAYER-UX logical action names, and how profiles map. | Schema + player UX owners |
| Q6 | Manifest → launch descriptor transform and `sessionId` minting. | Host / runtime owner |
| Q7 | URL schemes, checksums, caching, archive formats, and fetch timing. | Runtime owner |
| Q8 | Idempotency and failure semantics of `up`/`down` (§5.3). | CLI / runtime owner |
| Q9 | Manifest discovery rules and forward-compat policy for unknown keys. | CLI / SDK owner |
| Q10 | Per-OS `environment` extensions and real-host proof commands. | Platform owner |

Until Q1–Q10 are answered, implementations and docs must keep describing this contract as **contract-ready / unverified** and must not claim playability.
