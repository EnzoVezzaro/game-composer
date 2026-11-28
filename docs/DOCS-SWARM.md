# Docs swarm H1 — reconciliation against current `main`

**Owner:** docs-swarm worker H1.
**Ownership boundary:** `docs/DOCS-SWARM.md` is the only file authored or edited in this worktree. No product source, spec, config, example, or pre-existing document was modified. No Kiri restart, container action, push, merge, or deploy was performed. This document reconciles and indexes; it does not create, re-run, or upgrade evidence.

## Baselines

| Item | Revision | Note |
|---|---|---|
| Reconciliation target ("current `main`") | `536879a08b8150d77bed6e16ddfe53f9960bbc41` (`536879a`) | `origin/main` at the time of this pass. |
| This worktree branch | `EnzoVezzaro/gc-hy4-docs` @ `90584c380fe949141dda1cc552d3a977ac46b99d` | Roots at `988c487c42453e461bd4ef6ec51b1a2e0ce3d0b6` ("Initial commit"), an early ancestor of `main`. |
| Implementation baseline cited by main's docs | `321e188727d82dca419181c143d700a8f66febc3` (`321e188`) | CLI, validator, Kiri adapter, v0.2 schema, NES/SNES examples. |
| Closeout verification recorded in `main` | `7adbc6ed40f664e31179e05bcfb79ab3d35f9ff2` (`7adbc6e`) | See `docs/REPORT-INTEGRATION.md`; merged before `536879a`. |

The branch under reconciliation contains only `README.md` and `docs/user-guide.md`, both drafts from `988c487`/`90584c3`. `docs/acceptance.md`, `docs/architecture.md`, and `docs/roadmap.md` do not exist on this branch; they exist only on `main`. **Main 536879a is authoritative for all five documents.** Where a draft and main disagree, main wins; the reconciliation below records the decision so the owning workers can apply it without re-deriving it.

## 1. Reconciliation of the five documents

| Document | State on this worktree (`90584c3`) | State on `main` (`536879a`) | Reconciled position |
|---|---|---|---|
| `README.md` | Draft describing an illustrative `version: 1` manifest (`environment`/`emulator`/`game`/`config`/`resources`/`controls`) and a three-command lifecycle `up`/`status`/`down`. Nearly every capability is marked UNKNOWN; no launch was run. | v0.2 contract: `apiVersion: gamecomposer.dev/v0.2`, `runtime.engine: kiri`, named `services`, `config`/`up`/`ps`(`status`)/`logs`/`stop`/`down`, `--file`/`--no-open`, HTTPS URL + required SHA-256 sources. Status section separates Working / Prototype / Not implemented. | Use main's README. The draft's manifest shape is illustrative and superseded; do not port it. Keep the explicit "no Docker CLI/daemon/Compose file" wording and the rule that a successful `up` or HTTP 200 is not playability. Anchor verification claims to the current evidence docs, not only to `321e188`. |
| `docs/user-guide.md` | Draft of the same v1 illustrative shape; "intended behavior" throughout; `config`, resource units, control names marked UNKNOWN; "no E2E launch performed." | Implemented v0.2 field reference and CLI surface at `321e188`: exact service fields, `path`/`url`+`sha256` sources, `config` verified against both examples, `up`/`ps`/`logs`/`stop`/`down` semantics, exit codes, troubleshooting table. Still states playability is not claimed. | Use main's guide. Treat the draft's lifecycle table as intent, not verified behavior. Preserve the guide-scoped caveat "not exercised here" while pointing readers to the lifecycle evidence in §3 — absence of a claim in one document is not proof the repository never ran it. |
| `docs/acceptance.md` | Absent. | Evidence runbook. PASS bar: real launch, identified emulator, deterministic input, before/after frames, fresh-session repeat, reproducible artifacts. Status table marks CLI/schema/Kiri-local as implemented/locally checked and NES/SNES playability as **UNKNOWN (R1 open)**. Explicit: "a passing `config` or `ps` must never be quoted as a game-session pass." | Adopt main's acceptance policy verbatim for the five-doc set. Any `PASS` label on a host-local report must be scoped to that report and must not be quoted against this bar. |
| `docs/architecture.md` | Absent. | Labels Implemented vs Proposed at `321e188`; Kiri adapter rationale (argument vector, never `docker`); narrow Kiri USB/isochronous limitation; R2/R5 resolved; "no recorded E2E launch, so nothing here constitutes playability evidence." | Adopt. Keep the Kiri-capability vs game-device distinction. Do not convert "Kiri is Docker-API-compatible" into a graphics/audio/gamepad/streaming capability claim. |
| `docs/roadmap.md` | Absent. | Phase status at `321e188`: Phase 1 and 2 implemented (`config` executed on both examples), Phase 0 feasibility spike **open**, SDK/desktop/web scaffolds, streaming/distribution not started. Risk register and release evidence standard. | Adopt. Subsequent Kiri builder diagnostics and the container-create hang (§3) keep Phase 0 open; they are not evidence that the spike passed. |

## 2. Evidence separation — the governing rule

Two different kinds of evidence are repeatedly conflated in this repository. They must stay in separate buckets in all five documents.

| Bucket | What it actually proves | Typical artifacts | What it does **not** prove |
|---|---|---|---|
| **Kiri lifecycle / control-plane evidence** | Manifest parsing and schema validation; SHA-256-verified URL fetch and cache; content-addressed mounts; guest image build; **container create/start**; `ps`/`status` states; `logs`; loopback port publish; byte-exact HTTP 200 for page/loader/ROM; `stop`/`down` and preserved save/writable directories. | `931906ad…` (12/12 URL-source checks + real `config`), `f833ee75…` (two real Kiri runs: `config`/`up`/`status`/`down`, container `gc-19bdbea938a0-nes`, read-only local binds, all GETs 200 with byte-exact local hashes). | Rendering, audible audio, real controller input, in-game state change, playability. "Container running" and "HTTP 200" are prerequisites, not an E2E pass. |
| **Host-local playback evidence** | A real browser runs the shipped player with the pinned emulator core and a real game; real keyboard input is delivered and a recognisable in-game display change is captured in fresh sessions. | `250897e8…` (NES real-game: mike42 *8bit-table-tennis*, real Playwright keys, two fresh contexts, recognisable change), `6fc397a5…` (config-B local sources, held input, in-game frame change), `9597f0e4…` (INCONCLUSIVE), `a761db24…` (SNES INCONCLUSIVE: blank 2-colour canvas after input). | The Kiri product path. These runs used a temporary copy of `serve.py` with **only the port literal changed** and assets symlinked to committed blobs; no Kiri container was created or started. |

**Hard rule:** no playability `PASS` may be stated unless a single recorded run contains **real create/start + input + display**:

1. **Create/start** — the session/service under test is actually created and started (not merely described, parsed, fetched, built, or "would start"). A host-local server/player start is a create/start of the *host-local fixture only* and must be labelled as such; it is not a Kiri product-path start.
2. **Input** — deterministic real events delivered to the emulator, with keys/buttons, timestamps, and delivery or state acknowledgement recorded. A manifest `controls.mapping`, a mocked adapter, or a scripted JS call is not input evidence.
3. **Display** — timestamped before/after frame captures with distinct SHA-256 and a recognisable in-game change, plus a fresh-session repeat.

If any of the three is missing, the honest status is `UNKNOWN` / `INCONCLUSIVE`, never `PASS`. Source inspection, a successful build, a running container, an HTTP 200, a mocked test, a static page, autonomous animation/attract mode, or byte-identical "before"/"after" captures are prerequisites only. This is the bar defined in `tests/e2e-strategy/STRATEGY.md` (`a3343198…`) and restated in `docs/acceptance.md`, `docs/E2E-EVIDENCE-INDEX.md` (`c78e2069…`), and `docs/FINAL-EVIDENCE-MATRIX.md`.

Applied consequence: the two scoped `PASS` cells in the historical evidence matrix (`931906ad…` URL-source/CLI, `f833ee75…` Kiri-lifecycle/CLI) are **not** playability passes. The NES host-local `PASS` reports earn only a narrow **host-local playback** label and must never be written as a Kiri product-path or platform PASS; the SNES report is INCONCLUSIVE. Across the 96-cell matrix, `Playability = UNKNOWN` in **96 / 96** cells.

## 3. What current evidence actually establishes

- **Implemented, locally checked:** CLI flag surface and `config` on `gamecomposer.yml`, `examples/nes/gamecomposer.yml`, `examples/snes/gamecomposer.yml` (normalized JSON, no process started); strict v0.2 schema with `additionalProperties: false`, path containment and dependency/cycle checks. Resolves R5.
- **Kiri locally evidenced, lifecycle scope only:** `kiri version`/`kiri ps` on macOS; two real Kiri runs at `f833ee75…` with managed containers, read-only bind mounts, loopback publish and byte-exact asset delivery. Resolves nothing about playability.
- **Host-local playback, narrow:** NES real-game PASS (`250897e8…`) and config-B PASS (`6fc397a5…`); SNES input sequence INCONCLUSIVE (`a761db24…`, merged at `7adbc6e`); earlier synthetic-ROM NES work INCONCLUSIVE (`9597f0e4…`). All are host-local fallback runs, all explicitly outside the Kiri product path.
- **Open execution gate:** a real `gamecompose up` on the URL-based NES example timed out (~180 s) with no CLI output and no new container; the Kiri `POST /containers/create` path hangs in this environment while read endpoints respond. The controlled builder diagnostic is INCONCLUSIVE. Per coordinator decision, no daemon restart and no further create retries were attempted — and none are attempted here.
- **Still absent:** a filled `REPORT_TEMPLATE.md`, a raw launch/input log, an emulator identity record, a committed before/after frame pair with distinct digests, and any full Kiri create/start + input + display run. R1 stays open.
- **Platform boundaries:** only Linux guests launch; `windows`, `macos`, `steamos` are schema-accepted guest labels that fail preflight. Hosts other than macOS are UNKNOWN (vendor inference only). PS3/RPCS3 is BLOCKED — no adapter, core, firmware, game, or image.

## 4. Reproduction (read-only; no Kiri commands)

```sh
# Baselines and authority
git rev-parse main
git log -1 --format='%H %s' main          # 536879a docs: record current Game Composer closeout

# The five reconciled documents on main
for f in README.md docs/user-guide.md docs/acceptance.md docs/architecture.md docs/roadmap.md; do
  git show main:$f | shasum -a 256
done

# Evidence anchors cited above
git show --stat --oneline 321e188 f833ee75 931906ad 250897e8 6fc397a5 a761db24 7adbc6e

# No filled E2E report / no committed frame blobs
git ls-tree -r --name-only main | grep -iE 'report.*e2e|e2e.*report' || true
git rev-list --objects --all | grep -iE '\.(png|jpe?g|gif|webp|mp4|webm)$' | head
```

## 5. Bottom line

The five named documents on `main` at `536879a` are mutually consistent on the essential point: Kiri lifecycle success and host-local playback are different evidence tiers, and neither is a playability claim on its own. This reconciliation adopts `main` as authoritative, rejects the stale v1 draft manifest shape from this branch, and enforces the rule that no playability `PASS` is valid without real create/start + input + display in one recorded run. What remains is the unmet execution gate — no full Kiri product-path E2E run exists — plus the open Phase 0 spike, R1, and the non-Linux/PS3 blockers; none of that is resolved by this documentation-only change.
