# E2E-161: Kiri playable-path evidence checklist

**Baseline:** committed artifacts reachable from `main` at `e7f84c5`.
**Scope:** define the evidence required for one full Kiri product-path E2E result.
This checklist records existing evidence and its limits; it does not claim a run
passed or authorize a Kiri/container action.

## Pass rule

All four conditions below must be satisfied by one recorded product-path run.
Session 2 repeats the launch, permitted game load, and input-correlated display
conditions in a fresh session. A run that lacks any required raw evidence is
`INCONCLUSIVE`; evidence from separate runs or host-local fixtures cannot be
combined into a Kiri E2E `PASS`.

| Required condition | Evidence needed and exact paths | Existing evidence at `e7f84c5` / disposition |
|---|---|---|
| **1. Fresh Kiri launch** | In `tests/e2e-161/artifacts/session-1/`: `run-metadata.json` (UTC start/end, repository SHA, host/runtime versions, exact command and manifest); `up.stdout.txt`, `up.stderr.txt`, `up.exit-code.txt`; `kiri-ps.txt`; `kiri-inspect.json` showing a container created during this run and `running`; `container-logs.txt`; and `down.stdout.txt`, `down.stderr.txt`, `down.exit-code.txt`, `kiri-ps-after.txt`. Preserve raw output and record SHA-256 for every evidence file in `manifest.json`. | `tests/cli/evidence/SUMMARY.20261128T035131Z.md` and matching `up.20261128T035131Z.txt`, `kiri-ps.20261128T035131Z.txt`, `kiri-inspect.20261128T035131Z.txt`, `kiri-logs.20261128T035131Z.txt`, `down.20261128T035131Z.txt`, `kiri-ps-after.20261128T035131Z.txt` prove a historical create/start/down. They are from 03:51Z, use `tests/cli/gamecomposer.local.yml`, and predate the later recorded create wedge; retain as historical lifecycle-only evidence. They do not satisfy a new run's launch condition. |
| **2. Permitted real-game load** | For each session, `tests/e2e-161/artifacts/session-{1,2}/artifact.json` must identify the selected manifest, game title/source and permission/provenance, target, exact game and emulator SHA-256/byte count; `asset-verification.json` must show the loaded bytes match those pins; `emulator-state.json` and a timestamped emulator log or initial emulator-canvas frame must show that the identified emulator accepted the permitted game and reached its running game state. Use the committed NES candidate `examples/nes/gamecomposer.yml` with `examples/nes/evidence-real/table_tennis_v1.0.nes` and its `examples/nes/evidence-real/rom-identity.json` provenance record; state the applicable permission basis in `artifact.json`. Do not substitute the synthetic `examples/nes/green.nes`. | `tests/cli/evidence/http-rom.20261128T035131Z.txt` proves only HTTP delivery of the synthetic `green.nes` fixture from local `path` sources. The host-local real-game reports and ROM identity are valid input fixtures, but no committed record shows that this real game was loaded by a freshly created Kiri container. This condition remains unproven for the Kiri product path. |
| **3. Input-correlated emulator frames** | In each session directory, retain `input-events.json` with real control, down/up timestamps, delivery method and observable emulator-side acknowledgement; `idle-baseline.json` for autonomous changes; `frames/before.png` and `frames/after.png` as raw emulator-canvas captures with timestamps and SHA-256; and `frame-analysis.json` explaining the visible game-state change and why it exceeds the idle baseline. Tie every capture to the session's Kiri container ID and the loaded artifact hash. Browser viewport screenshots or HTTP 200 responses alone do not qualify. | Existing host-local examples are `examples/nes/evidence-real/session-{1,2}/raw-canvas/` plus `tests/e2e-nes-real/artifacts/sessions.json` and `analysis.json`, and `examples/nes/evidence-configb/session-{1,2}/raw-canvas/` plus `tests/e2e-nes-configb/artifacts/sessions.json` and `gate-assessment.json`. These substantiate narrow host-local input/display claims only; they are not tied to a Kiri-created container. The G3 Kiri attempt at `tests/e2e/artifacts/report.json` is `INCONCLUSIVE`: it reused a pre-existing container and reported no emulator canvas. |
| **4. Fresh second session** | In `tests/e2e-161/artifacts/session-2/`, retain the same launch, artifact verification, input, idle baseline, frames, analysis, and cleanup evidence as session 1. `run-metadata.json` must record a distinct fresh Kiri container/session identity and creation timestamp; `manifest.json` must index and hash both session directories and record the comparison. No browser storage, emulator state, container, or game state may be carried from session 1. | The host-local NES reports each have two fresh browser contexts, but not Kiri sessions. The 03:51Z CLI evidence is a single historical lifecycle record and contains no game input or frames. Neither can satisfy this product-path repeat condition. |

## Explicit exclusions

- **Stale 03:51Z CLI evidence:** `tests/cli/evidence/*20261128T035131Z*` is historical lifecycle and HTTP-delivery evidence for a test-owned local-source manifest and synthetic ROM. Its container's `Created` / `StartedAt` timestamps prove freshness only for that past run. Do not present it as a current launch, real-game load, input/display result, or E2E pass.
- **Host-local narrow PASSes:** `examples/nes/REAL-GAME-PLAYABILITY.md` and `examples/nes/CONFIG-B-PLAYABILITY.md`, with their raw evidence under `examples/nes/evidence-real/`, `examples/nes/evidence-configb/`, `tests/e2e-nes-real/artifacts/`, and `tests/e2e-nes-configb/artifacts/`, establish only the reports' narrow host-local browser scope. They used a localhost server rather than a Kiri-created container. Preserve the PASS label only with that scope; do not combine these artifacts with the historical CLI run to imply E2E.
- **No current full E2E pass:** `docs/internal/E2E-SWARM-REVIEW.md` explicitly finds that Kiri lifecycle runs have no input/frame evidence, and input-correlated NES runs are host-local. `docs/internal/REPORT-INTEGRATION.md` records the Kiri create gate. Until the four conditions are evidenced together as specified above, the product-path playability result remains `INCONCLUSIVE`.

## Evidence index contract

`tests/e2e-161/artifacts/manifest.json` must include each retained file's relative
path, SHA-256, timestamp, session ID, and the claim it supports. Keep failed or
inconclusive captures in the run directory and label the reason; never replace
them with a later successful capture under the same run ID.
