# Game Composer roadmap

**Status:** phases below are marked against the code in this checkout. Validation, the CLI/runtime adapter, and browser-player examples are implemented; host integration, a second adapter, control surfaces, and streaming are not. Dates and effort estimates are intentionally omitted until a full E2E pass is measured. Review findings R2 (Docker wording) and R5 (CLI existed only on paper) are closed in the owned docs; R1 (no E2E pass) remains open.

## Principles

- Prove runtime and device access before building polished UI around it.
- Keep the manifest versioned and runtime-neutral; make backend capabilities explicit.
- Separate game-library management, emulation, local runtime execution, and remote streaming.
- Treat games, firmware, emulator images, and manifests as untrusted input.
- Track docs/spec decisions separately from implementation evidence.
- Promote a claim only with a cited artifact or a recorded run; do not let a successful `config` or `kiri ps` stand in for playability.

## Phase 0 — feasibility spike

**Status: partially done, E2E gate open.** A named host/runtime path exists: Kiri on macOS `darwin/arm64` (Engine `27.5.1`, Kiri `0.2.2`) with read-only `kiri version` / `kiri ps` evidence in `docs/PLATFORM-MATRIX.md`. Two homebrew fixtures ship (JSNES + *8-Bit Table Tennis*, EmulatorJS 4.2.3 + *Pocket Bugs*) with pinned URLs/digests. Kiri images/containers with loopback port mappings were observed during closeout, so the launch path has been exercised. **Remaining:** a reproducible written E2E report (launch → input → audio → save → stop → repeat) with exact versions and before/after captures. Until it exists, no capability is proven playable and the gate on native acceleration / broad controller support / browser streaming still holds.

## Phase 1 — manifest and validation core

**Status: implemented for v0.2.** `gamecomposer/core.py` parses YAML/JSON, rejects duplicate keys, validates against `specs/game-compose.schema.json` (Draft 2020-12, unknown fields fail closed), canonicalizes and confines project-relative paths, checks dependency references and cycles, and produces deterministic normalized output via `config`. No image is executed during validation. **Remaining:** align the older v0.1 design text (`docs/GAMECOMPOSER-SPEC.md`, `specs/game-compose-v0.1.md`) with the shipped v0.2 field names, and add a general capability-negotiation contract rather than hard-coded checks.

## Phase 2 — CLI and local runtime adapter

**Status: implemented.** `cli.py` exposes `config`, `up`, `ps`/`status`, `logs`, `stop`, `down` with `--file`/`--no-open` and documented exit codes; `runtime.py` builds/reuses images, verifies and caches HTTPS assets by SHA-256, uses argument vectors and read-only mounts, applies cpus/memory limits, publishes browser output on loopback, and implements idempotent `up` plus reverse-dependency `stop`/`down` with an active-dependent guard and preserved saves. `config` and `--help` on all three shipped manifests were checked locally at closeout. **Remaining:** a two-service example with `depends_on` and distinct saves/output assignments, a second adapter to demonstrate portability, and recorded negative-case runs (cycle, checksum mismatch, capability failure).

## Phase 3 — SDK and adapter contract

**Status: partial.** `gamecomposer/sdk.py` exposes `load_manifest`, `run_project`, and a `RuntimeAdapter` protocol over the same `api.execute` path used by CLI and desktop. The separate `sdk/` TypeScript package provides types and unit tests but no running host service. **Remaining:** the proposed Rust core SDK, a generated/maintained shared type contract with CI checks, and a small example adapter satisfying the interface without importing Kiri details.

## Phase 4 — desktop and browser control surfaces

**Status: partial.** `gamecomposer/desktop.py` (Tk) opens a manifest, selects services, and calls the same host API as the CLI; it has no recorded E2E run. The Electron shell in `desktop/` is an independent prototype that shows **UNVERIFIED** and disables lifecycle actions. **Remaining:** a local authenticated host service with project registration, origin checks, serialized mutations, and a browser UI; verify that both surfaces drive the same session and that unauthorized sessions cannot start/stop/read logs.

## Phase 5 — interactive streaming

**Status: not implemented.** `browser-local` renders in the operator's browser from a local HTTP page; it is not an encoded remote game stream. **Remaining:** select and test a transport for video/audio/controller input, clocking, latency, reconnect, and authentication, with a repeatable browser E2E on a named network. An HTTPS tunnel that only forwards a web port is not sufficient proof.

## Phase 6 — compatibility and distribution

**Status: not started.** Local install is `python -m pip install -e .`; no signed/checksummed releases, clean-machine installation runs, upgrade/rollback policy, or third-party license review is published. **Remaining:** exercise installation from a clean machine for each advertised target and attach an E2E report; keep unsupported targets failing visibly.

## Risk register

| Risk | Status / mitigation |
| --- | --- |
| Kiri's Compose support mistaken for game-device support | Guard: Phase 0 E2E must prove rendering, input, and audio on the exact host; Compose compatibility is not proof. Still open. |
| Docker wording conflict (R2) | **Resolved in owned docs:** Kiri is Docker-API-compatible; no user-managed Docker dependency. One sentence used in README, user guide, acceptance, architecture, and this roadmap. |
| CLI documented before it existed (R5) | **Resolved:** the CLI, entry points, and validator exist and `config` was executed on all shipped manifests. |
| No E2E pass record (R1) | **Open.** Implemented launch orchestration is not a playability pass; need a completed `REPORT_TEMPLATE.md` with input and before/after display captures. |
| Field validation unowned (R7) | Implemented in `gamecomposer/core.py` against the v0.2 schema; docs/spec alignment remains. |
| Windows/Linux support vendor-inferred | Keep evidence tier visible in `docs/PLATFORM-MATRIX.md`; do not lift `SUPPORTED` out of context. SteamOS stays UNKNOWN. |
| Web management confused with browser streaming | Control plane and data plane remain distinct phases; neither web control nor remote streaming is implemented. |
| Game content rights and firmware distribution | User-supplied/homebrew assets only; both examples pin provenance and digests; no bundled commercial ROM/BIOS. |
| Runtime socket exposure or unsafe manifests | Path containment, argument vectors, no socket mounts, isolated/loopback network, explicit launch, visible `config` plan. |
| Runtime lock-in | Only the Kiri adapter exists; a second adapter and general capability negotiation are still needed to demonstrate portability. |

## Release evidence standard

For each compatibility claim, record the test target, software versions, device path, exact steps, result, and limitations. Label evidence as **documented**, **implemented / locally checked**, or **live E2E**. Do not describe a mocked adapter, a static build, a successful image pull, `kiri ps`, a `config`/`up` command, a web dashboard, or source-level inspection as proof of an interactive game session.
