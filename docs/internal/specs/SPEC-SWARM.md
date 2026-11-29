# SWARM H7 — `gamecomposer.yml` schema / interface reconciliation

**Status:** review artifact. **Ownership:** this file (`specs/SPEC-SWARM.md`) is the only file authored in this worktree. No source, schema, manifest, test, or other spec file was edited; nothing was pushed or merged.

> **No playability claim.** This is a static, code-level review. No lifecycle action (`config` / `up` / `ps` / `status` / `logs` / `stop` / `down`) was executed here, and no launch → input → display E2E pass record exists for any emulator/game pair (review finding R1). Code-level review is not execution and is not evidence that a game is playable. Facts not established by a reviewed artifact are **UNKNOWN** and must not be advertised as fact.

**Authority.** The authoritative structural contract is [`game-compose.schema.json`](../../../specs/game-compose.schema.json) (JSON Schema draft 2020-12, `apiVersion: gamecomposer.dev/v0.2`); the shipped `gamecomposer.yml` and the example manifests use that version. [`game-compose-v0.1.md`](../../../specs/game-compose-v0.1.md) (`gamecompose.dev/v0.1`) and [`interfaces-v0.1.md`](../../../specs/interfaces-v0.1.md)'s proposal-only surfaces are superseded; normative prose lives in [`docs/GAMECOMPOSER-SPEC.md`](../../GAMECOMPOSER-SPEC.md). Status labels match that document: `EVIDENCED` = backed by a cited reviewed artifact (code review, not execution); `UNKNOWN` = not established by any reviewed artifact.

## 1. Artifacts reviewed and method

| Artifact | Role in this review |
| --- | --- |
| `gamecomposer.yml`, `examples/nes/gamecomposer.yml`, `examples/snes/gamecomposer.yml` | Shipped manifests; both declare `apiVersion: gamecomposer.dev/v0.2`, `runtime.engine: kiri`, and a `services` mapping. |
| `specs/game-compose.schema.json` | Authoritative v0.2 field/type/enum contract; `$defs` for `argv`, `projectPath`, `source`, `service`. |
| `gamecomposer/cli.py`, `gamecomposer/api.py`, `gamecomposer/core.py`, `gamecomposer/runtime.py`, `gamecomposer/sdk.py` | Implemented CLI, shared API, loader/validator, Kiri adapter, Python SDK. |
| `pyproject.toml` | Installed entry points (`gamecompose`, alias `game-compose`, desktop variants) and `jsonschema` dependency. |
| `sdk/src/config.ts`, `sdk/src/lifecycle.ts` | TypeScript SDK boundary: YAML parsing and generic lifecycle transport. |
| `docs/GAMECOMPOSER-SPEC.md`, `docs/REVIEW-NOTES.md`, `docs/PLAYER-UX.md`, `tests/e2e-strategy/` | Context for findings R1/R3/R7 and the no-playability boundary. |
| `ls -la gamecomposer/game-compose.schema.json`, `python3 -c "import jsonschema, yaml"` | Read-only checks: the package schema copy is a symlink to the canonical file; `jsonschema` is **not** installed in this authoring environment. |

Method: each schema field and each CLI action was traced to the code path that consumes or enforces it. No artifact was executed; no judgment was made about whether a game runs.

## 2. Schema ↔ implemented CLI reconciliation

### 2.1 Root and structural fields

| Schema / manifest surface | Implemented behavior | Status / evidence |
| --- | --- | --- |
| Default filename `gamecomposer.yml`; `--file` / `-f` override | argparse option; default in `gamecomposer/cli.py`. The schema does not own the filename. | `EVIDENCED` (`cli.py`) |
| `.json` parsed with `json.loads`, other suffixes via YAML | `core.load()` branches on suffix. | `EVIDENCED` (`core.py`) |
| Root must be a mapping; duplicate YAML keys rejected | Root type check plus custom `SafeLoader` mapping constructor in `_yaml_load`. | `EVIDENCED` (`core.py`) |
| `apiVersion: gamecomposer.dev/v0.2` (`const`) | `Draft202012Validator` in `core.load()` rejects other values; `gamecomposer.yml` and both examples comply. | `EVIDENCED` (schema + code); execution `UNKNOWN` (§3) |
| `name`: 1–80 chars, `^[a-zA-Z0-9][a-zA-Z0-9._ -]*$` | Schema-only constraint; no separate imperative check found. | `EVIDENCED` (schema) |
| `runtime.engine: kiri` only, no extra keys | Schema `const` + `additionalProperties: false`; no other engine dispatched by the runtime. | `EVIDENCED` (schema, `runtime.py`) |
| `services`: 1–64 entries, keys `^[a-z][a-z0-9_-]{0,62}$`, each a `service` object | Schema `minProperties`/`maxProperties`/`propertyNames`/`$ref`; Python validates before use. | `EVIDENCED` (schema + `core.load`) |
| Unknown fields rejected | `additionalProperties: false` at root and in every object. | `EVIDENCED` (schema) / `UNKNOWN` in TS (§3) |
| `depends_on`: optional, max 64, unique, valid names | `core.order()` resolves references, rejects self-dependency and cycles, computes stable topological start order; `runtime._names()` adds transitive dependencies; stop uses reverse order; `_dependents_outside()` refuses a selection that strands an active dependent. | `EVIDENCED` (`core.py`, `runtime.py`) |

### 2.2 Per-service sections

| Section (required members) | Implemented behavior | Status / evidence |
| --- | --- | --- |
| `console`: `platform` (required), `model` (optional) | Schema rejects `generation` / `systemAssets` from the v0.1 draft. `platform` is an emulated-target id, not an emulation proof. | `EVIDENCED` (schema) |
| `environment`: `os`, `command`, `args`, `workingDir`, `env`; exactly one of `image` / `build`; optional `distribution` | Schema `enum` + `oneOf`. `_capability_check()` fails closed for any `os` other than `linux` and for a service with neither `image` nor `build`. `_build_if_needed()` builds from a `Dockerfile` in the build context. | `EVIDENCED` (schema, `runtime.py`) |
| `source` (`emulator.source`, `game.source`): `{path}` or `{url, sha256, maxBytes?}` | `_normalize_source()` requires `./`-rooted paths or HTTPS URLs with a SHA-256; `_source_path()` downloads to a content-addressed `.gamecomposer/cache`, verifies the digest, and enforces `maxBytes` capped at 8 GiB. | `EVIDENCED` (`core.py`, `runtime.py`) |
| `emulator`: `source`, `executable`, `args` | Arguments are an argv vector (never a shell string); `{game}` / `{emulator}` placeholders are substituted in `_run_service()`. | `EVIDENCED` (`runtime.py`) |
| `game`: `title`, `source`; optional `platform` | Title/source consumed for the mount; no `assets` / `license` field in v0.2. | `EVIDENCED` (schema, `runtime.py`) |
| `controls`: `gamepads` (0–8), `mapping` | Intent only; `_capability_check()` rejects `gamepads > 0` without a browser output. | `EVIDENCED` (schema, `runtime.py`) |
| `resources`: `cpus` (>0, ≤256), `memory` | Passed to Kiri as `--cpus` / `--memory`; enforcement by Kiri is `UNKNOWN`. | `EVIDENCED` (code) / `UNKNOWN` (enforcement) |
| `storage`: `saves`, `writable` | `_ensure_dirs()` rejects overlapping paths and mounts them at `/gamecomposer/saves` and `/gamecomposer/user`; `down` preserves them. | `EVIDENCED` (`runtime.py`) |
| `network`: `mode` `none` or `bridge` | `_capability_check()` requires `bridge` when `browser-local` output is requested; other modes fail closed. | `EVIDENCED` (schema, `runtime.py`) |
| `outputs`: `video` / `audio` = `browser-local` or `none`; optional `port` | `browser-local` publishes a loopback URL (`http://127.0.0.1:<host port>/`) that the CLI opens unless `--no-open`; it is browser-executed emulation, **not** relayed video. The v0.1 `web-stream` output is absent from v0.2. | `EVIDENCED` (`cli.py`, `runtime.py`, schema) |
| `lifecycle`: `restart` (`never` / `on-failure`), `stopGraceSeconds` (0–3600) | `stopGraceSeconds` → `--stop-timeout` on stop; whether `restart` is honoured is `UNKNOWN`. | `EVIDENCED` (code) / `UNKNOWN` (`restart`) |

### 2.3 CLI surface

| CLI surface | Implemented behavior | Status / evidence |
| --- | --- | --- |
| `gamecompose [--file PATH] [--no-open] <action> [SERVICE ...]`; alias `game-compose` | argparse in `cli.py`; both names registered in `pyproject.toml`. | `EVIDENCED` |
| `config` | Loads, schema-validates, normalizes paths, orders selected services, prints normalized **JSON**, starts no process (`api.execute`). | `EVIDENCED` (`api.py`, `core.py`) |
| `up` | Builds/selects the image, provisions mounts and env, starts selected services in dependency order, prints one line per service with a loopback URL when browser output is requested; opens the first URL unless `--no-open`. | `EVIDENCED` (`cli.py`, `runtime.py`) |
| `ps` / `status` | Reports Kiri-observed state per selected service (`absent`, `running`, other Kiri strings) plus URL when running. Exact state strings / authoritative enum are `UNKNOWN` (R3). | `EVIDENCED` (code) / `UNKNOWN` (enum) |
| `logs` | Prints labelled Kiri logs; a failed read raises instead of returning empty success. | `EVIDENCED` (`runtime.py`) |
| `stop` / `down` | Stop in reverse dependency order, preserve saves/user data; `down` removes owned containers. | `EVIDENCED` (`runtime.py`) |
| Exit codes | 0 success; 1 `RuntimeError` / `OSError` (operation/runtime); 2 `ValueError` including `ManifestError` (invalid input/validation). | `EVIDENCED` (`cli.py`) |
| Selection: no names selects all; explicit names add transitive dependencies; stranding selection refused | `core.order()` + `runtime._names()` / `_dependents_outside()`. | `EVIDENCED` |
| `--json` flag; structured per-service result objects; stable diagnostic codes; plan-revision/stale-revision rejection | Not implemented in reviewed code. | `UNKNOWN` / target (R5, interfaces-v0.1.md) |
| Manifest discovery beyond `--file` (ancestor search, alternate filenames) | No implementation found. | `UNKNOWN` |

**Reconciliation result:** at code-review level the v0.2 schema field names, shapes, enums, and required sections are consistent with what `core.py`, `api.py`, and `runtime.py` consume; the CLI action set matches the lifecycle contract. The gaps are in execution evidence, the TypeScript validator, target-only surfaces, and unowned/unspecified behaviors, enumerated in §4. No non-owned artifact was changed on account of this review.

## 3. Validator ownership (finding R7)

| Boundary | Owner | What is enforced | Status |
| --- | --- | --- | --- |
| Python loader — structural | **Python CLI/runtime owner** — `gamecomposer/core.py::load()` | `jsonschema.Draft202012Validator.check_schema()` then `iter_errors()` against `specs/game-compose.schema.json`; errors sorted by path and raised as `ManifestError` (a `ValueError` → CLI exit 2). Root mapping type, duplicate YAML keys, `./`-rooted in-project paths, and dependency references/cycles are additionally checked imperatively. | `EVIDENCED` (code); execution `UNKNOWN` here |
| Schema artifact | Schema owner — `specs/game-compose.schema.json` | Single source of truth for fields/types/enums; the package copy `gamecomposer/game-compose.schema.json` is a symlink to it, so loader and spec cannot drift. | `EVIDENCED` (`ls -la`, `pyproject.toml` package-data) |
| Runtime preflight | Runtime owner — `gamecomposer/runtime.py::_capability_check()` | Fail-closed checks that are **not** schema validation: non-`linux` guest OS, missing `image`/`build`, browser output without `bridge`, gamepads without browser output, unsupported network mode. | `EVIDENCED` (code); execution `UNKNOWN` |
| TypeScript SDK | **UNIDENTIFIED / unassigned** — `sdk/src/config.ts::parseConfig()` | YAML-level rules only: `uniqueKeys`, mapping root, frozen result, source-tagged `ConfigParseError`. No field-level validation, no import of the shared JSON Schema, no schema version check. | `EVIDENCED` (boundary); validator owner `UNKNOWN` |

- R7 is **partially closed**: field-level validation has a named owner and implementation on the Python side; the TypeScript side has neither. A read-only `import jsonschema` attempt in this authoring environment failed (`ModuleNotFoundError`), so no `config` validation run is recorded here — runtime behavior of the validator remains `UNKNOWN` at execution level, matching [`docs/GAMECOMPOSER-SPEC.md`](../../GAMECOMPOSER-SPEC.md) §7 and §8.
- Consequence: "schema-valid" means "passes the Python loader's `jsonschema` check when that dependency is installed," not "verified on every SDK surface" and not "the manifest can launch a game."

## 4. UNKNOWN register

| ID | Topic | Why `UNKNOWN` | Owner / next evidence |
| --- | --- | --- | --- |
| U1 | Execution of schema validation | `jsonschema` not installed here; no `config` run recorded. | CLI/runtime: run `config` with the dependency installed and record V3–V7 results. |
| U2 | TS field-level validator (R7) | `parseConfig` is schema-agnostic; no owner identified. | SDK owner: implement a validator or decide explicitly to stay schema-agnostic. |
| U3 | `ps` / `status` state enum | Exact Kiri strings unreconciled with the eight player states (R3). | Unassigned: name an authoritative enum and map Kiri strings to it. |
| U4 | Capability negotiation | `RuntimeAdapter.capabilities()` is declared but not consulted by the Kiri adapter; no CLI/API endpoint. | Runtime owner (spec Q3). |
| U5 | `resources` enforcement and `lifecycle.restart` | Passed to Kiri (`--cpus`, `--memory`, `--stop-timeout`), but effect not verified. | Runtime owner (spec Q4). |
| U6 | Manifest → launch descriptor and `sessionId` minting (R3) | No producer found; this spec/schema is not the owner. | Unassigned — must be assigned (spec Q6). |
| U7 | Manifest discovery beyond `--file` | No ancestor search or alternate filenames implemented. | CLI/SDK owner (spec Q9). |
| U8 | `--json` and exact CLI/TS result shapes | Not implemented; TS results are `Result = unknown`. | CLI/SDK owner (spec Q1). |
| U9 | URL source fetch details | Redirect policy, archive extraction, mixed local+URL sources, fetch timing beyond launch not established. | Runtime owner (spec Q7). |
| U10 | Concurrent mutating-command serialization | No lock found in reviewed code. | CLI/runtime owner. |
| U11 | TS transport / cancellation | No concrete transport bundled; `AbortSignal` honoring and partial state unknown. | SDK/transport owner. |
| U12 | Playability (R1) | No launch → input → display E2E pass record. | E2E owner; **no playability claim is made here**. |
| U13 | Image handling | Reviewed adapter builds from `environment.build` and mounts sources; image-pull behavior not established. | Runtime owner. |
| U14 | Repeated `up` / `down` semantics | Fingerprint check and required teardown are evidenced; broader idempotency/failure behavior is not. | CLI/runtime owner (spec Q8). |

## 5. Review conclusion

The v0.2 schema and the implemented CLI are consistent at the level of reviewed code: field names, types, enums, service sections, dependency ordering, and the seven lifecycle actions all have a corresponding consumer, and the Python loader is the identified owner of field-level validation against the single canonical schema. Validator ownership is unresolved on the TypeScript SDK, and validation was not executed in this environment. All items in §4 remain `UNKNOWN`; in particular there is **no playability claim**. This review changed only `specs/SPEC-SWARM.md` — no source edits, no push, no merge.
