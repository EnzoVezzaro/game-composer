# Game Composer integration and E2E strategy

## Purpose

Prove that a generated game can be launched in a real emulator, receive player input, and render the resulting state on its display. Source inspection, successful generation, mocked emulator APIs, screenshots of a static image, or a process that merely starts do not prove playability.

This strategy defines evidence requirements. It does not assert that any game, target, or emulator currently passes them. Select the emulator and target from the product's supported configuration; do not silently substitute a mock or host preview.

## Executable harness

Run `NODE_PATH="$(npm root -g)" node tests/e2e/run.mjs` from the repository root with Playwright and its Chromium browser installed. `GC_E2E_PORT` may select a free local port (default `18080`); `E2E_SESSIONS=2` requests two fresh contexts. The harness launches the checked-in `examples/nes/green.nes` cartridge in the actual JSNES browser player, checks that the server served the exact bytes, and records the `/status` route result plus the browser's Playing/Saved/Restored status UI states. It exercises the real `POST /checkpoint` and `GET /checkpoint` save/load controls, then samples emulator canvas pixels during idle animation and after holding the NES A control (X key). It passes only when idle animation is observed and the post-input pixel changes fall below 35% of the idle changes, so ordinary autonomous animation cannot count as an input response. Screenshots and a machine-readable run record are written to ignored `tests/e2e/artifacts/`.

The current player does not implement `GET /status`; the harness records that endpoint's HTTP status instead of treating the status UI as an HTTP API. A 404 is a documented product gap, not a successful status API check. The checkpoint endpoints are the implemented player controls and are exercised end-to-end through the UI and browser requests.

This minimal probe is an executable input-to-state harness, not a general pass for arbitrary generated games. For a different target/game, supply an explicit deterministic input and expected state signal before treating its result as playable-path evidence.

## Test layers

1. **Integration:** Use the actual Game Composer generation/build path and the produced artifact. Check that the artifact exists, is non-empty, has the expected target format, and can be handed to the selected emulator. These checks are prerequisites, not playability evidence.
2. **Emulator launch:** Start a real emulator instance and load the produced artifact through its normal launch path. Capture emulator identity/version, target, launch command or equivalent action, process/session identity, timestamps, and launch logs. A successful process start alone is insufficient: record evidence that the emulator accepted the artifact and reached its running game state.
3. **Input:** Deliver at least one deterministic, documented player input through the real emulator input channel (for example, a key/button press and release). Record the control, delivery method, timestamps, and observable acknowledgement. Prefer an action whose outcome is distinguishable from the initial state. Measure an idle interval first when the game animates autonomously, and require a change pattern that cannot be explained by that baseline.
4. **Display/state proof:** Capture emulator display output before and after input. Include timestamped screenshots or frames and, when available, a state signal such as changed pixels, a game counter, or an in-game response. Explain what changed and how it demonstrates that the input affected the running game. Keep raw capture files with the report.
5. **Repeatability and cleanup:** Repeat the launch/input observation at least once from a fresh emulator session. Record failures and retries. Close emulator processes and remove only test-owned temporary artifacts.

## Required pass criteria

Mark **PASS — playable path evidenced** only when all are true:

- The exact generated artifact and its checksum are recorded.
- A real emulator is identified and shown to have loaded that artifact.
- A real input was sent to the emulator and its delivery is evidenced.
- The observed response exceeds or differs from the autonomous-animation baseline; a changing frame alone is not evidence of input response.
- Before/after display captures are attached and show a relevant response to the input.
- The observation succeeds in two fresh sessions, or a justified project-specific repeat count is documented.
- The report includes enough commands, configuration, versions, timestamps, and artifacts for another person to reproduce the run.

Otherwise mark **FAIL** for a demonstrated defect or **INCONCLUSIVE** when evidence is missing, ambiguous, or the environment prevented a valid run. Do not convert an inconclusive run into a pass based on unit tests, static inspection, build success, mocked input, or an unverified screenshot. Keep emulator startup, input delivery, rendering, and game-response failures distinct in the findings.

## Evidence handling

- Preserve unedited raw logs and display captures; record paths and SHA-256 checksums in the report. Redact secrets from shared logs while retaining local raw evidence securely.
- Synchronize or record clock/timezone and use timestamps to correlate launch, input, and frames.
- Note whether display capture is emulator output or a host/UI screenshot. A host screenshot of an emulator window is acceptable only if the loaded game content and its response are visible.
- Record all manual interventions. If a human must interact with the emulator, describe the exact action and do not imply automation.
- Attach failure evidence as well as successful evidence. Do not discard failed attempts or relabel infrastructure failures as product passes.

## Suggested scenario record

For each supported target, choose one minimal game with a visible, deterministic response to a single control. Define the initial screen, the input, and the expected visible change before running. Use the report template for each target/build; if the project has no known supported emulator or deterministic scenario, record that gap and report **INCONCLUSIVE** until one is specified.
