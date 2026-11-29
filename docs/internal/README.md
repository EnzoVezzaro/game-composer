# Development records

These files are kept for history. They are the handoffs, reviews, audits, evidence
indexes and implementation plans written while Kitty was built, before the public
release. They describe the tree as it was on the day each one was written, so commit
hashes, local paths, item numbers and "next steps" in them can be out of date.

They are not user documentation. For how to install and use Kitty, start at the
[README](../../README.md) and the [docs index](../README.md).

| Group | Files |
| --- | --- |
| Handoffs and reports | `HANDOFF.md`, `HANDOFF-174.md`, `REPORT.md`, `REPORT-INTEGRATION.md`, `IMPLEMENTATION-LOG.md` |
| Plans | `PR1-5-IMPLEMENTATION-PLAN.md`, `specs/SPEC-SWARM.md` |
| Reviews | `OVERALL-REVIEW.md`, `REVIEW-NOTES.md`, `INTEGRATION-SWARM.md`, `DESKTOP-SWARM-REVIEW.md`, `E2E-SWARM-REVIEW.md`, `E2E-INDEPENDENT-REVIEW.md`, `REA-UI-AUDIT.md` |
| Security reviews | `SECURITY-REVIEW.md`, `SECURITY-REVIEW-GC3.md`, `SECURITY-INDEPENDENT-REVIEW.md`, `SECURITY-CLAUDE-SWARM.md`, `SECURITY-DOCS-SWARM.md` |
| Evidence and audits | `E2E-CONSOLIDATED.md`, `E2E-EVIDENCE-INDEX.md`, `EVIDENCE-SWARM.md`, `FINAL-EVIDENCE-MATRIX.md`, `DESKTOP-E2E-EVIDENCE.md`, `PLAYER-EVIDENCE.md`, `MVP-REPOSITORY-AUDIT.md`, `MVP-SANDBOX-GATE-AUDIT.md`, `acceptance.md` |
| Platform research | `PLATFORM-SWARM.md`, `PS3-ADAPTER-FEASIBILITY.md`, `PS3-GUEST-ADJUDICATION.md`, `SWARM-CLAUDE-PROBE.md`, `research/project-landscape.md` |
| Registry and assets | `REGISTRY-EXPANSION.md` (the staged catalog that became the public registry), `DESKTOP-ICON.md` |
| Branch cleanup | `BRANCH-CLEANUP.md`, `branch-cleanup/*.patch`, `desktop-tray-175-handoff.md` |

Raw evidence (logs, JSON records, screenshots) stays next to the code it checks, under
`docs/evidence/`, `tests/*/evidence/` and `desktop/docs/screenshots/`.
