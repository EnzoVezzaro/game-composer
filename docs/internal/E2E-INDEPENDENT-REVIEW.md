# Independent E2E Claims Review

## Scope and disposition

- Reviewed revision: `321e188727d82dca419181c143d700a8f66febc3` (`feat: integrate Game Composer runtime and examples`).
- Review timestamp: `2026-11-27T22:37:05-0500 EST`.
- Scope: independently challenge claims about game launch, player input, and rendered game output. No source files were changed and no E2E session was launched as part of this review.
- **Disposition: UNVERIFIED for playable E2E.** The reviewed tree contains the E2E strategy and an empty report template, but no completed run report or timestamped before/after display captures. The repository documents runnable examples and a runtime path; these are not evidence that a real emulator accepted a game, received input, and rendered the resulting state.

## Claim-by-claim assessment

| Claim in revision | Status | Finding and exact command/evidence |
|---|---|---|
| README calls the Python lifecycle and “browser-based NES example” **Working**. | **UNVERIFIED** as an E2E/playability claim. | Source and manifest establish that an implementation is present, not that it ran in a real browser or responded to input. The README's suggested launch is `gamecompose up`, but no timestamped run evidence accompanies it. Exact documentation locator: `git grep -n -i -E 'Working:|browser-based NES example' 321e188 -- README.md`. |
| README and SNES example describe `gamecompose up` as building/starting a service and providing an interactive local player; the SNES page says browser video/audio/controller input are handled by EmulatorJS. | **UNVERIFIED** for live behavior and **UNVERIFIED** for playable response. | The command printed in the docs is `gamecompose --file examples/snes/gamecomposer.yml up`; the README NES command is `gamecompose up`. Neither command alone proves the emulator loaded the artifact, input reached it, or the display changed. Exact documentation locator: `git grep -n -i -E 'gamecompose.*up|interactive local browser|Video/audio rendering|browser-based NES' 321e188 -- README.md examples`. |
| Platform matrix says there is no game-playability claim and that its recorded Kiri container proves only container service, not launch/input/display. | **VERIFIED** as a correctly bounded statement in the document; the historical Kiri observations were not rerun here. | Its described commands (`kiri version`, `kiri boot --pings 2`, `kiri ps`) prove runtime/container facts only. Exact locator: `git grep -n -A 4 'Playability boundary' 321e188 -- docs/PLATFORM-MATRIX.md`. No emulator identity, input event, or frame pair is attached there. |
| User guide and game-composer spec say no E2E launch/input/display evidence is recorded and do not claim playability. | **VERIFIED** against the committed tree at the reviewed revision. | Exact evidence inventory: `git ls-tree -r --name-only 321e188 | rg -i '(^|/)(REPORT|E2E|.*evidence|.*frame|.*capture)'` returns only the strategy and report template; `git grep -n -i -E 'no E2E|playability is not claimed|launch, input, display' 321e188 -- docs/user-guide.md docs/GAMECOMPOSER-SPEC.md`. The wording in the user guide that no launch was run “while writing this guide” is a historical author assertion; its past event is **UNVERIFIED** independently because it has no run timestamp or attached evidence. |
| E2E strategy and acceptance docs require a real emulator launch, deterministic real input, before/after frames, timestamps, and repeat sessions. | **VERIFIED** as requirements/specification only; **UNVERIFIED** as completed execution. | Exact locator: `git grep -n -E 'Emulator launch|Input:|Display/state proof|Fresh-session repeat|before and after|timestamp' 321e188 -- tests/e2e-strategy/STRATEGY.md tests/e2e-strategy/REPORT_TEMPLATE.md docs/acceptance.md`. The report template is blank; requirements do not establish a pass. |
| Player UX says its contracts are not playability evidence and gates any playability statement on real-browser/real-core scenarios. | **VERIFIED** as a documented claims policy; **UNVERIFIED** as scenario execution. | Exact locator: `git grep -n -E 'Playability disclaimer|requires the E2E scenarios|real browser|Before.*scenarios' 321e188 -- docs/PLAYER-UX.md`. There are no execution artifacts in the revision. |

## Evidence bar for a VERIFIED playable claim

No claim that an example is playable or that launch/input/display works can be promoted to VERIFIED from this revision. A follow-up run must record, in one report tied to the commit and exact game/core/browser/host matrix:

1. The exact generation/build and launch commands, their exit results, and an ISO-8601 timestamp with timezone for each event.
2. The real emulator name/version, host/runtime identity, loaded artifact path and SHA-256, and evidence the emulator reached the running game state.
3. A deterministic input control plus press and release timestamps and evidence of delivery to that emulator.
4. Raw, timestamped before-input and after-input frames with SHA-256 values, plus an explanation of the visible in-game response. Static page screenshots or an HTTP 200 are insufficient.
5. A fresh second-session repeat with its own launch, input, and before/after frame evidence, or a documented justification for a different repeat count.

Use `tests/e2e-strategy/REPORT_TEMPLATE.md`; preserve raw logs and captures. A process/container start, served page, loaded JavaScript/ROM, source inspection, or manifest validation does not satisfy the launch → input → display bar.

## Reproduction of this review's evidence inventory

Commands were run from the repository root against the checked-out `321e188` tree:

```sh
git rev-parse 321e188^{commit}
git ls-tree -r --name-only 321e188 | rg -i '(^|/)(REPORT|E2E|.*evidence|.*frame|.*capture)'
find . -type f \( -iname '*.png' -o -iname '*.jpg' -o -iname '*.jpeg' -o -iname '*.webp' -o -iname '*.mp4' -o -iname '*.webm' \) -not -path './.git/*' -not -path '*/node_modules/*' -print
```

The tracked-file search finds the strategy and blank template only. The workspace search finds no raw image/video captures. This is a revision/workspace inventory, not proof that evidence could not exist outside the repository.
