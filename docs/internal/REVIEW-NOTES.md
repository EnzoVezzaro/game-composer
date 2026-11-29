# Independent Review Notes — Game Composer (Item 159)

**Reviewer:** worker 5/5 (review). **Date:** 2026-11-27.
**Ownership:** this file is the only file authored in this worktree. No source edits, no push, no merge, no deploy.

## Scope and method

Reviewed the four requested artifacts plus their companion documents, all authored in parallel worktrees and uncommitted at review time:

| Area | Artifact reviewed | Source worktree |
| --- | --- | --- |
| README | `README.md`, `docs/user-guide.md` | `gc-hy4-docs` |
| Platform matrix | `docs/PLATFORM-MATRIX.md` | `gc-hy4-platform` |
| Schema spec | `docs/GAMECOMPOSER-SPEC.md` | `gc-hy4-schema` |
| Player UX | `docs/PLAYER-UX.md` | `gc-hy4-playerux` |
| Supporting evidence read | `tests/e2e-strategy/STRATEGY.md`, `REPORT_TEMPLATE.md` (`gc-codex-e2e`); `sdk/src/config.ts`, `sdk/src/lifecycle.ts`, `sdk/test/sdk.test.mjs` (`gc-codex-sdk`); `desktop/docs/review-note.md` (`gc-codex-desktop`) | — |

To check the platform matrix's "local evidence" claim rather than take it on trust, I re-ran read-only `kiri version` and `kiri ps` against `/Users/mac/.kiri/bin/kiri`. The versions and the running `gamecomposer-e7b05b83e5f0-nes:local` container are real. Attempts to reach `docs.runkiri.com/{install,cli,windows,linux,faq}` returned no HTTP response from this environment, so the vendor tier could not be independently confirmed here.

## Bottom line

All four artifacts are unusually disciplined: each explicitly refuses to claim playability and uses `UNKNOWN` / `SPECIFIED` / `ACCEPTANCE TARGET` labels instead of asserting unverified behavior. The set is internally consistent on that point and safe to publish as a **contract**.

The product itself is **specified, not demonstrated**: there is no E2E pass record, no CLI, no schema validator, no runtime, no player implementation, and no manifest→descriptor bridge anywhere in the reviewed worktrees. Before anything is described as working, the gaps below need owners and evidence; before merge, the wording conflict in R2 needs resolving.

## Findings

| ID | Severity | Area | Finding |
| --- | --- | --- | --- |
| R1 | High | E2E evidence | No E2E pass record exists for any emulator/game pair. |
| R2 | High | Cross-cutting | Docker/container wording conflicts between README and platform matrix. |
| R3 | High | Schema + player UX | Manifest→descriptor mapping and `sessionId` minting are unowned; two competing state vocabularies. |
| R4 | Medium | Platform matrix | Windows/Linux `SUPPORTED` is vendor-inferred, not locally proven; vendor URLs unverifiable here. |
| R5 | Medium | README | Quickstart presents a CLI that does not exist in any reviewed worktree. |
| R6 | Medium | Player UX | Entire browser player surface is inferred; no implementation and no agreed canonical play surface. |
| R7 | Medium | Schema | Field-level validation (V3–V7) has no identified implementation or owner. |
| R8 | Low | Platform matrix | Local-evidence snippet is trimmed/point-in-time; one known failure is disclosed but waved away. |
| R9 | Low | README | Companion-doc links resolve only after all parallel worktrees are merged. |
| R10 | Low | Player UX | Two minor input-mapping ambiguities (Start long-press; A/S dual use). |

### R1 — No E2E evidence at all (High)

`docs/PLAYER-UX.md` §10.1 defines seven required scenarios (cold launch, keyboard input, gamepad, pause/resume/restart/exit, all error codes, gamepad reconnect, blur/visibility). `tests/e2e-strategy/STRATEGY.md` defines launch → input → display → repeat pass criteria, and `REPORT_TEMPLATE.md` is an unfilled template. No report, harness code, before/after frames, checksums, or emulator identity record was found in any worktree. Schema §8 and the platform matrix's "Playability boundary" both correctly concede this.

**Flag:** every capability in these documents is contract-level only. Do not let the phrase "SUPPORTED" in the platform matrix or "intended behavior" in the README be quoted as playability evidence. A playability claim needs at least one completed report for a named emulator/game/browser matrix, including the fresh-session repeat.

### R2 — Docker / container-image wording conflict (High, inferred capability)

- `README.md`: "Game Composer does **not** use Docker — there is no Docker daemon, Compose file, or container image to install."
- `docs/PLATFORM-MATRIX.md`: Kiri is "the Docker-API-compatible container runtime used to compose and run Game Composer workloads"; its local evidence shows `gamecomposer-e7b05b83e5f0-nes:local` running (confirmed live during review).
- `docs/GAMECOMPOSER-SPEC.md` §2.3 threads the needle: a Docker-API-compatible Kiri engine is a fact about Kiri, not a user-facing Docker dependency; whether the implementation builds or pulls images is `UNKNOWN`.

The schema's nuance is defensible, but the README's absolute negative is stronger than the evidence and reads as contradicted by an observed container image. **Recommendation:** change README to "no user-managed Docker dependency" and have platform/schema use the same sentence, so the three documents cannot be read as disagreeing.

### R3 — Unowned manifest→descriptor bridge and state vocabularies (High)

`GAMECOMPOSER-SPEC.md` §6 lists eight descriptor concepts with no manifest equivalent or only an approximate one (`sessionId`, `game.id/version`, core id/version/platform, checksum, sizeBytes, inputProfile) and assigns the transform to "host/runtime," which is not represented in any reviewed worktree. `PLAYER-UX.md` §11 items 1 and 3 raise the same questions and leave them open. Without that mapping the player cannot be launched from a manifest at all.

Separately, schema §5.2 requires `status` to distinguish four states but leaves identifiers `UNKNOWN`, while `PLAYER-UX.md` §5.2 defines a different eight-state machine. Nobody owns the reconciliation. **Recommendation:** assign one owner to the descriptor transform and session minting, and make one document authoritative for the state enum before integration.

### R4 — Windows/Linux support is vendor-inferred (Medium)

The platform matrix marks Windows and Linux `SUPPORTED` (Windows as beta) on vendor documentation only, with "exact command that proves it" entries that were not run on those hosts. I could not reach `docs.runkiri.com` from this environment (all endpoints returned no HTTP response), so those rows are vendor-attested, not independently verified. macOS `SUPPORTED` is genuinely locally evidenced and I reproduced `kiri version` / `kiri ps` successfully. SteamOS `UNKNOWN` is correctly argued (read-only root, `.deb`/`.rpm` installer, no vendor statement). **Recommendation:** keep the evidence tier visible in the status cell itself, e.g. `SUPPORTED (vendor, not run here)`, so the word SUPPORTED cannot be lifted out of context.

### R5 — CLI is documented before it exists (Medium)

README's "What you need" table says the `gamecompose` CLI is "available on your PATH," and the quickstart runs `gamecompose up / status / down`. No CLI implementation, packaging, or adapter exists in any reviewed worktree; schema §7 records the same finding, and README itself later calls flags and distribution `UNKNOWN`. The SDK only supplies a generic `LifecycleTransport` facade with no concrete adapter. **Flag:** the quickstart is aspirational and cannot be executed today; label the commands as the target interface, not a usable install.

### R6 — Player UX describes an uninstantiated surface (Medium)

`PLAYER-UX.md` specifies a WebAssembly browser player, Gamepad API handling, a runtime event stream, nine error codes, and an accessibility contract. No player code, runtime, event channel, or descriptor producer exists in the reviewed worktrees; §10.3's acceptance checklist is entirely unchecked. `gc-codex-desktop` describes a deliberately independent Electron shell whose preload injects `undefined` and shows **UNVERIFIED**, and the SDK is transport-agnostic — so §11's question of whether the browser player is the canonical surface for SDK and desktop is genuinely open. **Flag:** treat the whole document as a target contract; do not assume desktop or SDK inherits it.

### R7 — Schema validation is unimplemented (Medium)

`GAMECOMPOSER-SPEC.md` marks V3–V7 (`SPECIFIED`) and admits the validator is unidentified. I verified `sdk/src/config.ts` enforces only YAML-level rules (root mapping, `uniqueKeys: true`, source-tagged `ConfigParseError`), and its three tests cover parsing and operation forwarding only. No field-level validation exists. **Flag:** "normative schema" currently means "agreed text," not enforced behavior.

### R8 — Local-evidence snippet drift (Low)

The platform matrix's `kiri ps` block shows two containers, but a live `kiri ps` during review also showed `moby/buildkit:buildx-stable-1` and different uptime values. This is a point-in-time/trimmed transcript, not falsification, but it should say so. The disclosed `kiri update --check` failure (`io: Invalid argument (os error 22)` on macOS) is fairly characterized as not engine health, yet it remains an unexplained observed error worth keeping in an issues list.

### R9 — Cross-worktree links (Low)

README links `docs/user-guide.md`, `GAMECOMPOSER-SPEC.md`, `PLATFORM-MATRIX.md`, `PLAYER-UX.md`, and `REVIEW-NOTES.md`; none of these exist in this worktree yet (they live in four sibling worktrees). The links are correct only after all siblings are merged together. Verify link resolution post-merge before publishing.

### R10 — Player input ambiguities (Low)

`PLAYER-UX.md` §6.3 assigns both `Start` and `SystemPause` to `buttons[9]` (long-press or L3 "configurable") without a timing/disambiguation rule, while §6.1 requires `SystemPause` never to reach the emulator. §6.2 reuses A/S for both menu movement and `FaceWest`/`FaceNorth` without stating how §6.4's no-double-fire rule applies. Small contract gaps, not capability claims, but they will bite the implementer.

## What is done well

- Every artifact carries an explicit playability disclaimer and refuses to convert target behavior into a verified claim — this is the right posture for item 159.
- Schema `SPECIFIED` / `EVIDENCED` / `ACCEPTANCE TARGET` / `ILLUSTRATIVE` / `UNKNOWN` labels make the evidence boundary auditable; §8's verification table is a good model.
- Platform matrix separates Kiri engine compatibility from game playability, and does not infer SteamOS support from the Linux row.
- Player UX §10 ties every playability claim to named E2E scenarios with a claims policy.
- The SDK honestly exposes a generic transport with no assumed result shape, rather than inventing a status payload.

## Gate before a playability claim

1. Produce at least one completed `REPORT_TEMPLATE.md` for a named emulator/game/browser pair with launch, input, before/after display frames, checksums, and a fresh-session repeat (R1).
2. Resolve R2 wording across README, platform matrix, and schema; resolve R3 ownership of descriptor mapping / session minting / state enum (R2, R3).
3. Land the CLI, field validator, runtime event channel, and player implementation, or keep the docs labelled contract-only (R5, R6, R7).
4. Mark Windows/Linux rows as vendor-attested until run on real hosts (R4).
5. Confirm all cross-worktree links post-merge (R9).
