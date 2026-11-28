# Game Composer emulator E2E report

## Run identity

- Status: `PASS — playable path evidenced` / `FAIL` / `INCONCLUSIVE`
- Run ID:
- Date/time and timezone:
- Operator or automation revision:
- Repository revision:
- Scenario and supported target:

## Artifact

- Generation/build command or UI path:
- Build result and relevant log path:
- Artifact path and format:
- Artifact size:
- SHA-256:
- Input-probe cartridge SHA-256 (when using `examples/nes/green.nes`):

## Emulator launch

- Emulator name, version, and source:
- Host OS/device:
- Target configuration and relevant settings:
- Launch command or exact launch action:
- Emulator process/session identity:
- Launch timestamp:
- Evidence that the artifact loaded and reached the running game state (log/frame/state signal):
- Raw logs and checksums:

## Browser lifecycle and endpoints

- `GET /status` HTTP status and availability:
- Browser status transitions and timestamps (Playing/Saved/Restored):
- Control endpoints exercised (method/path/status):
- Checkpoint response shape and evidence:
- Missing endpoint limitations:

## Input and observed response

- Initial state expected:
- Input control, press/release sequence, and delivery method:
- Input timestamp(s):
- Evidence input reached the emulator:
- Idle baseline interval and autonomous pixel changes:
- Expected visible response:
- Actual visible response:
- Post-input pixel changes and ratio to idle baseline:
- Before-frame path, timestamp, and SHA-256:
- After-frame path, timestamp, and SHA-256:
- State signal or comparison method (if available):
- Interpretation: explain why the evidence ties the visible response to this input in the running game.

## Fresh-session repeat

- Session 2 launch timestamp and outcome:
- Session 2 input and outcome:
- Session 2 before/after capture paths and checksums:
- Additional repeats or reason for a different repeat count:

## Findings and disposition

- Product failures:
- Environment/infrastructure failures:
- Retries and manual interventions:
- Cleanup performed:
- Missing or ambiguous evidence:
- Final rationale for status:
- Reproduction steps:

## Evidence index

| Evidence | Path/URI | Timestamp | SHA-256 | What it proves |
|---|---|---|---|---|
| Build/launch logs | | | | |
| Emulator identity/state | | | | |
| Input delivery | | | | |
| Session 1 before/after frames | | | | |
| Session 2 before/after frames | | | | |

For the executable NES probe, retain `tests/e2e/artifacts/report.json` and its before/after PNGs. The JSON records the artifact checksum, browser version, idle and post-input canvas changes, ratio, input time, and screenshot checksums. A pass requires a nonzero idle animation baseline and a post-input change count below 35% of that baseline; this explicitly rejects autonomous animation as a false positive.
