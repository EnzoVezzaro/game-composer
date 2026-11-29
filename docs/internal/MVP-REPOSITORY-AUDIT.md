# Repository cleanup and MVP readiness

Goal: start a Kiri sandbox, start the emulator, load a game and actually play it. No new product features in this PR. This is an audit and cleanup brief, not a release certification.

## Findings and required changes

- README.md: reconcile the desktop scaffold/disabled-actions claims with desktop/README.md and the actual bridge; replace the old 321e188 verification paragraph with current scoped evidence. Provide a short gamer quickstart and a separate developer path. Explain that browser-based emulation runs in the browser even when assets are served from a sandbox; do not claim emulator isolation until verified.
- docs/roadmap.md: obsolete status snapshot at 321e188; replace with MVP gates and move future features to a separate backlog. Reconcile Rust SDK proposal with the actual Python/TypeScript implementation.
- specs/game-compose-v0.1.md: explicitly superseded; archive or remove from active docs after updating incoming links. Keep v0.2 schema and normative specification authoritative; PR #5 remains proposed until merged and tested.
- docs/GAMECOMPOSER-SPEC.md: reconcile historical no-playability statement with scoped NES host-local evidence; distinguish host-local from actual sandbox execution. Check schema, CLI and SDK against code.
- docs/FINAL-EVIDENCE-MATRIX.md: explicitly historical, not current release status. Archive historical snapshots, agent swarm reports and duplicate review notes (DOCS-SWARM, E2E-SWARM-REVIEW, EVIDENCE-SWARM, INTEGRATION-SWARM, PLATFORM-SWARM, SECURITY-CLAUDE-SWARM, SECURITY-DOCS-SWARM, DESKTOP-SWARM-REVIEW, PS3-GUEST-SWARM, IMPLEMENTATION-LOG). Verify references before deleting duplicates; retain unique security findings and reproducible evidence, not agent chatter.
- docs/PLATFORM-MATRIX.md: distinguish vendor runtime support, locally tested host support and actual game playability. Do not advertise untested Windows/Linux/SteamOS combinations as playable.
- templates/README.md: ten templates pass schema/asset checks per existing documentation, not necessarily gameplay; label each by verified capability. Review all ten.
- Landing page: no site directory in main, repository homepage unset, Pages API returned 404. Locate actual deployment/source before editing; verify all public claims against evidence.
- License: adopt MIT for original project code (simple permissive reuse); preserve third-party licenses, attribution and ROM/BIOS restrictions. Audit redistribution rights before applying license, add root LICENSE and package metadata, and confirm copyright attribution. Do not relicense third-party assets.
- Public content: use Humanizer skill if available, then human editorial review. Plain, direct English; no agent names, internal task IDs, inflated claims or repetitive caveats. Two audiences: players who want to install and play; game developers who want manifests, integration and reproducible environments. Keep normative technical language in specifications.

## MVP acceptance

From a clean supported host, verify real sandbox creation, actual emulator process location/isolation, game launch, visible frames, real input, audible sound where enabled, save persistence, stop/down and repeatability. Record versions and limitations. Browser-only emulation is not proof of emulator execution inside the sandbox. Run unit/integration tests and validate links and examples. Preserve raw evidence outside the public quickstart. No simulated run may be called a real pass.

Audit limits: initial static review of main and five open RFCs; no fresh gameplay or test run, no landing source verified. Do not merge or implement RFCs #1–5 as part of this cleanup.
