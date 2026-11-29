# Swarm Evidence Index — Game Composer at `main` 536879a

**Owner:** dispatched worker `SWARM H5` (`task_ec910df25fe6`).
**Ownership:** `docs/EVIDENCE-SWARM.md` is the only file authored in this worktree. No product source, spec, example, or existing document was edited. No push, merge, deploy, Kiri/container/daemon, or other agent's worktree was touched.
**Baseline indexed:** `536879a08b8150d77bed6e16ddfe53f9960bbc41` (`main` / `origin/main`, "docs: record current Game Composer closeout").
**This document indexes committed evidence; it does not create, re-run, or upgrade it.**

## 0. Why this index exists

Many parallel workers produced evidence on separate branches; `main` at `536879a` has since integrated those commits. `docs/FINAL-EVIDENCE-MATRIX.md` is an explicitly *historical* snapshot at `08176de`, and `docs/E2E-EVIDENCE-INDEX.md` was written against `321e188`/`c78e206` when most of those artifacts were still branch-only. This index is the current, read-only inventory of the evidence-bearing artifacts that are **actually committed in the tree at `536879a`**, with their exact commit SHA and content SHA-256, labelled `PASS`, `INCONCLUSIVE`, or `BLOCKED`, and split into two streams:

- **Control plane** — manifest/schema/source handling, CLI/Kiri lifecycle, HTTP asset delivery, SDK/desktop adapters, security reviews, and the review/strategy/matrix documents. A control-plane PASS is a scoped *tooling* claim; it is never a playability claim.
- **Playable stream** — browser/game evidence: real or synthetic ROMs, canvas frames, input timestamps, and the before/after display correlation described by `tests/e2e-strategy/STRATEGY.md`.

## 1. Method and label semantics

- **Exact SHA.** For each artifact the table gives the full 40-hex **commit SHA** of the last commit on `main` that touched the path (`git log -1 --format=%H main -- <path>`), plus the **content SHA-256** (`git show main:<path> | shasum -a 256`). The commit SHA is the authoritative "exact SHA" used by the prior evidence matrices; the content hash makes the indexed blob independently checkable.
- **Time.** Evidence runs are dated by their own committed reports (UTC or git author time, US Eastern for the 2026-11-27 artifacts); filesystem mtimes are not used.
- **`PASS`** — a scoped assertion substantiated by an executed, hashable artifact *at the scope the artifact itself states*. It never means "the product is playable." Two kinds appear below: control-plane delivery/lifecycle PASSes and two deliberately **narrow host-local playability PASSes** whose authors explicitly exclude Kiri, other hosts, and overall playability. No PASS is inferred from source inspection, a served page, an HTTP 200, a mocked unit test, a container start, a blank template, or a static screenshot.
- **`INCONCLUSIVE`** — evidence was attempted or partially captured but the committed bar was not met, no raw/hashable artifact of the required class exists, or the historical event cannot be re-verified from the commit. This is also the label for "UNKNOWN" cells of the historical matrix wherever an artifact exists but proves no run.
- **`BLOCKED`** — structurally impossible with this repository today: no manifest, core, image, or operator-supplied asset (PS3), or no runnable guest (non-Linux), regardless of host.
- **No fabricated PASS.** A label is copied from the artifact's own verdict or derived from a committed artifact's content; nothing is upgraded. Where a document claims a live event but attaches no raw log/frame, the *report's presence* is PASS while the *event* is INCONCLUSIVE (see C1.7, C2.3). Every playability proposition that lacks a launch → real input → before/after frames → fresh-session repeat bundle stays INCONCLUSIVE. The evidence bar is `tests/e2e-strategy/STRATEGY.md` (`276dce2…`); `docs/E2E-CONSOLIDATED.md` (`fd24a24…`) and `docs/E2E-EVIDENCE-INDEX.md` (`c78e206…`) apply the same bar.

## 2. Commit ledger integrated into the indexed baseline

Full SHAs (short form in parentheses). All are real commits in the shared object DB and are ancestors of `536879a`.

| Short | Full SHA | Subject (evidence relevance) |
|---|---|---|
| `321e188` | `321e188727d82dca419181c143d700a8f66febc3` | feat: integrate Game Composer runtime and examples (baseline for early evidence) |
| `a334319` | `a3343198b3852ec6776830196a97ed5f90c072d6` | test: add end-to-end strategy (evidence bar) |
| `931906a` | `931906ad705de35801c004e9d7ec0f31d98f0e8d` | test(url-source): verify URL-based emulator and game source handling (H5) |
| `f833ee7` | `f833ee7524e02e2e6651f73114e9528b68321e95` | test(cli): capture real Kiri lifecycle evidence for local-source NES |
| `770a9a4` | `770a9a460877bcb80290b30f700a04cb62961a73` | test: add Python SDK lifecycle contracts |
| `c52804d` | `c52804deb6b552d529a6b5c2479426541b8fc7b6` | test(sdk): complete config and lifecycle contract coverage |
| `d6d47f9` | `d6d47f992b5bb0d64eaa1b9eff384b27e85d94b6` | Connect desktop shell to Game Composer API |
| `7a13318` | `7a133186e14538173e420bfa981232f61b359a0f` | docs: add independent E2E claims review |
| `4c9684f` | `4c9684fccbad7ca2094bfe81161e2d9f9ecaef9f` | docs: add overall E2E and security review |
| `ec721ed` | `ec721ed83e3d09340bbc09f1854d0e32429d7c45` | docs: add independent security review |
| `272387f` | `272387f378f0a0897de30e02c9e0f8e881918c7b` | docs: add read-only security review for item 159 H8 |
| `c78e206` | `c78e20692a95f234002fecf210a0009481207325` | docs: add E2E evidence index with per-finding PROVEN/UNPROVEN status (H9) |
| `08176de` | `08176defbe4538f7d819c1b358a9ec0cdb636aff` | docs: add final honest evidence matrix (96 cells) |
| `c152507` | `c152507c73cc8d0df3c68b6fae9d5cc35d60825f` | test(schema): validate v0.2 schema against shipped manifests (3/3 pass) |
| `970d588` | `970d5885c1a18c71a9448bfc146099be6eb4fb8c` | test: exercise manifests against the JSON schema |
| `fd24a24` | `fd24a24b6443e45747a7e0d25e509cac1ec47e1b` | docs: consolidate independent E2E evidence review (H3) |
| `276dce2` | `276dce2fca8a2bb69e5981781dc6344fccc91b55` | test: cover browser player lifecycle and controls |
| `73cfd83` | `73cfd83325fd3e17c193fc708acf789ebf713798` | docs: report PS3 adapter feasibility blockers |
| `64aaa5b` | `64aaa5bf54f2b3780e55566fc19f82eae5a65552` | docs: adjudicate PS3 and guest OS targets |
| `c99b4de` | `c99b4ded6a576f52e54f7d8ee850892add1bfb13` | fix: require player readiness across lifecycle paths |
| `2c51c4d` | `2c51c4df1fc0c27ceba2521b1921c595f6824397` | examples/nes: host-local NES playability evidence (INCONCLUSIVE) |
| `97bcddf` | `97bcddf64ac5e820518b6aa1a209213fbfce4e96` | test(e2e): capture G3 Kiri browser evidence (INCONCLUSIVE) |
| `f6ce65f` | `f6ce65f169f5a683f37a70e175b7fd65ba9daaed` | test: verify live Kiri desktop lifecycle |
| `cbfb336` | `cbfb3361f844a97a58f984eceb7a907eee935e91` | test: add independent URL source verification evidence |
| `9ff46e5` / `fce4389` | `9ff46e5711d7fdc633d931c84e2ed0237b83636c` / `fce43890e4181eedc8b7d93c496395cb10d92ee9` | test: controlled `DOCKER_BUILDKIT=0` Kiri builder diagnostic (INCONCLUSIVE) |
| `beaddd5` | `beaddd573ae952bcd65865285c723f33877ea0d2` | test(snes): record R1 fallback evidence and honest INCONCLUSIVE verdict |
| `250897e` / `f98cded` | `250897e881066f106d3d5abfc5e3c3f43617c5f5` / `f98cded55177dda88f3aa5719493344c28e17ae2` | NES real-game host-local playability evidence; redact signed URL tokens |
| `6fc397a` | `6fc397a574d40ed51e9a45402c5b217341ad243c` | Item 159: CONFIG B host-local NES playability evidence (narrow PASS) |
| `a761db2` | `a761db24be7fd4497d8d1a1944b95ad74ae22810` | Add narrow macOS host-local SNES playability evidence (INCONCLUSIVE) |
| `536879a` | `536879a08b8150d77bed6e16ddfe53f9960bbc41` | docs: record current Game Composer closeout (indexed baseline) |

## 3. CONTROL-PLANE evidence index

Labels are scoped to the operation named in the last column. "PASS" here never asserts game playability.

| ID | Artifact path (all on `main`) | Exact commit SHA | Content SHA-256 | Label | Scoped claim / boundary |
|---|---|---|---|---|---|
| C1.1 | `tests/schema/validation-run.log` | `c152507c73cc8d0df3c68b6fae9d5cc35d60825f` | `4e2b12f28b454619c2c8cab512f90a47aba2b64aeceb086f140b5453485ae954` | **PASS** | 3/3 shipped v0.2 manifests validate, 0 errors, `check_schema: PASS`. Schema only; no URL fetch, Kiri launch, or playability. |
| C1.2 | `tests/schema/pytest-run.log` | `c152507c73cc8d0df3c68b6fae9d5cc35d60825f` | `b0c66417c31ef0f603e6b2fb888ce397b076b017cb7e477278c0d5e5572dfe31` | **PASS** | Cross-check 2 passed. |
| C1.3 | `tests/schema/core-load-run.log` | `c152507c73cc8d0df3c68b6fae9d5cc35d60825f` | `525f6afef9819c666b3d1ad3d273c28b2374e2098a647c923d29f31618e67b8b` | **PASS** | Package-loader cross-check 3/3. |
| C1.4 | `tests/schema/negative-control-run.log` | `c152507c73cc8d0df3c68b6fae9d5cc35d60825f` | `ceffda459328bffadd4962fac83ea013e85c443e2033965f12c3dcec07448dfb` | **PASS** | 2 expected errors on in-memory malformed manifest; error reporting is live. |
| C1.5 | `tests/schema/README.md` | `c152507c73cc8d0df3c68b6fae9d5cc35d60825f` | `9515cb01687abfd95b85c4b47e4c413d71fb840705d35c119e7a55bc87606230` | **PASS** | Consolidated H7 result and limitations. |
| C2.1 | `tests/url-source/EVIDENCE.md` | `931906ad705de35801c004e9d7ec0f31d98f0e8d` | `55e8023211f012e1f3eda2f35d3588cafcec73b388c42313ad57981be78fe00a` | **PASS** | 12/12 checks: live HTTPS fetch, SHA-256 match, `maxBytes`, zero-network cache reuse, read-only mounts, fail-closed negatives. No Kiri/emulator/playability. |
| C2.2 | `tests/url-source/URL-VERIFICATION-REPORT.md` | `cbfb3361f844a97a58f984eceb7a907eee935e91` | `c871fba45e73e56b48757841d0350641c82ea1e6bfb96c84f440351dc08bfc30` | **PASS** | Independent report, `VERDICT=PASS`, verbatim transcript; source handling only. |
| C2.3 | `tests/url-source/evidence/transcript.log` | `cbfb3361f844a97a58f984eceb7a907eee935e91` | `ad961ea3ba1e5f97fe8980955424ca2b25abff68672017223b3e999d6cf20802` | **PASS** | Raw 129-line command/response transcript backing C2.2. |
| C2.4 | `tests/url-source/evidence/independent-transcript.log` | `cbfb3361f844a97a58f984eceb7a907eee935e91` | `723d6c1f1df89c0cbb64d94a02ecb07db187a6291ac291941e6fb1212872a542` | **PASS** | Second verbatim transcript. |
| C2.5 | `tests/url-source/README-INDEPENDENT.md` | `cbfb3361f844a97a58f984eceb7a907eee935e91` | `6a5d712922d5947763394151c67e930e7e9bd6487b089fa30153c38760327c0a` | **PASS** | Documents the read-only verification suite. |
| C2.6 | `tests/url-source/run.sh`, `tests/url-source/verify_url_source.py` | `931906ad705de35801c004e9d7ec0f31d98f0e8d` / `cbfb3361f844a97a58f984eceb7a907eee935e91` | `718c94112cb42ee277f912832604af76b1c9d9e24cb2c683d458e23031730381` (run.sh), `d23e104f4684d48230b818be549eef6f0c7f417b83b41d8dc1c41f89d53cb365` (verifier) | **PASS** | Executable harness; output behavior, not playability. |
| C3.1 | `tests/cli/evidence/SUMMARY.20261128T035131Z.md` | `f833ee7524e02e2e6651f73114e9528b68321e95` | `dd6acef01a396424f6a49891c48ca9571c56cbce935be7588fca0a1323cdd4fc` | **PASS** | Two real Kiri runs on Darwin arm64: `config`/`up`/`status`/`down`, container `gc-19bdbea938a0-nes` running with read-only binds, HTTP 200 byte-exact for page/core/ROM/license. Self-limited: no input, frames, saves, or playability. |
| C3.2 | `tests/cli/evidence/*.20261128T035131Z.txt` (13 files) | `f833ee7524e02e2e6651f73114e9528b68321e95` | e.g. `up` `d9d394889d443d5d6964dcc49822db86288abb2c4e5b049deb1a58444fa0dd00`, `kiri-inspect` `4ae0ab66c44295d49437cf23fe27d5ca5d467bcf14af72f7cc693b446629609e`, `http-rom` `3d454dd8da5ff173518a6e859aa0228ee0df9009dc698c273b144f3a737355dc` | **PASS** | Raw CLI/Kiri/HTTP logs (environment, config, up, status, down, ps, inspect, logs, http-root/jsnes/rom/license) backing C3.1. |
| C3.3 | `tests/cli/evidence/SUMMARY.20261128T035019Z.md` | `f833ee7524e02e2e6651f73114e9528b68321e95` | `a5db65445bc9d1b0049162428edac4ed1acc07f5fcaf949a6962a791f0b769bf` | **PASS** | First of the two real local-source Kiri runs; same boundary. |
| C3.4 | `tests/cli/README.md`, `tests/cli/gamecomposer.local.yml` | `f833ee7524e02e2e6651f73114e9528b68321e95` | `148f26fa…` (README), `e57b8cd7…` (manifest) | **PASS** | Runbook and the only executed local-source manifest; NES only. |
| C3.5 | `tests/desktop/LIVE_KIRI_EVIDENCE.md` | `f6ce65f169f5a683f37a70e175b7fd65ba9daaed` | `d5f2ff22e2dec785ac612d4c6eb9d65a04122a71d9c9dfc0f35eebf1dd5e5b0f` | **PASS** (lifecycle), **INCONCLUSIVE** (render) | Opt-in live test: `up`/`status`/`down` succeeded through the desktop bridge; `GET /`,`/jsnes.js`,`/rom` returned HTTP 200 with expected sizes. No frame captured (browser access host unavailable); not a play session. |
| C3.6 | `tests/e2e/artifacts/report.json` (G3) | `97bcddf64ac5e820518b6aa1a209213fbfce4e96` | `70059d0502575a6e481946488b803d070c81c7d8afb0a750cb216bd4aecf2152` | **PASS** (control), **INCONCLUSIVE** (playable) | CLI returned `nes: running`, player HTML served HTTP 200 (SHA `757dd3e2…`), but `/status` 404 and `/rom`,`/jsnes.js`,`/checkpoint` timed out; `canvases=0`, `status: INCONCLUSIVE`. |
| C4.1 | `sdk/test/sdk.test.mjs` | `95f45c9d66e7803695548db0e989f2239ceb1639` | `9459e4c18dd186b9f77ef6e68ca2f0b636d6106ca1abce8e299a83e54b7f4ab6` | **PASS** (contract) | Mocked transport; config parsing and `up`/`down`/`status` forwarding. Not live Kiri, not playability. |
| C4.2 | `tests/python-sdk/test_lifecycle_contract.py` | `770a9a460877bcb80290b30f700a04cb62961a73` | `cf4fb58f0eeed2ca2813715b5b50b112bbae0462683446149f3aea7571f5e669` | **PASS** (contract) | `unittest.mock.patch` replaces runtime `invoke`/`execute`; no runtime launched. |
| C5.1 | `desktop/test/contract-adapter.test.cjs` | `4bdb5ba77f125f01bcca0ae051063a0a21d52c08` | `894fbd82c96c5c0989009195a4754a03011e6e592fc940c36b456ff6f311c22b` | **PASS** (code wiring) | Bridge/API tests; no live desktop UI or rendered game. |
| C5.2 | `desktop/docs/review-note.md` | `af369866fb99627d2e184ccb85d1547b0fa7572b` | `2493162ae5fd6f79955020d4184c34ce0906f3504ccd75a66e3654dbec39dd6c` | **INCONCLUSIVE** (UI) | Adapter wiring implemented; UI remains unverified. |
| C6.1 | `tests/cli/evidence/VERDICT-buildkit0.20261128T052614Z.md` | `fce43890e4181eedc8b7d93c496395cb10d92ee9` | `f31fdd288d7f6e213bfe927762be458800b2d7cbcda0357f5f39ccf3c36e5473` | **INCONCLUSIVE** | `DOCKER_BUILDKIT=0` build hung 180.007 s, SIGKILL, no image, no root cause assigned; does not localize the Kiri builder hang. |
| C6.2 | `tests/cli/evidence/kiri-build-dockerbuildkit0.20261128T052614Z.txt` | `fce43890e4181eedc8b7d93c496395cb10d92ee9` | (raw log in commit) | **INCONCLUSIVE** | Raw diagnostic log backing C6.1. |
| C7.1 | `docs/SECURITY-REVIEW.md` | `272387f378f0a0897de30e02c9e0f8e881918c7b` | `945e513f344f87cbfc4907bea07bc912d27bd765185edd8389cd1a90703244c9` | **PASS** (static review) | 5 Medium / 6 Low / 2 Informational; no High reachable from loopback deployment. No runtime launched. |
| C7.2 | `docs/SECURITY-REVIEW-GC3.md` | `04d1ca3e7a32b6b12dd72a8477d5ccd8e1a97da7` | `b281547201a6eada8e3f817cfd099ff2d19156c35de56c3209e673319c026f8c` | **PASS** (static review) | 3 Medium / 8 Low / 1 Informational; no Critical/High. |
| C7.3 | `docs/SECURITY-INDEPENDENT-REVIEW.md` | `ec721ed83e3d09340bbc09f1854d0e32429d7c45` | `a707846b16f0913865a5e555f59094b34b2b8eeae6709e882424ea4745f19596` | **PASS** (static review) | One conditional Medium: HTTPS asset URL redirects are not revalidated (`gamecomposer/core.py:66-70`, `runtime.py:129-135`). Source-only; no playability claim. |
| C8.1 | `tests/e2e-strategy/STRATEGY.md` | `276dce2fca8a2bb69e5981781dc6344fccc91b55` | `775ad6089d2780d618dcd8aa9a0e8fe40471e06aeaafe41cfa88c8ad9cbd199d` | **PASS** (criteria), **INCONCLUSIVE** (run) | Defines the launch → input → display → fresh-repeat bar and rules out static/HTTP/mock evidence. Requirements only. |
| C8.2 | `tests/e2e-strategy/REPORT_TEMPLATE.md` | `276dce2fca8a2bb69e5981781dc6344fccc91b55` | `31b530cd4cafa46391d37912b5081bafdd8b0fc8ff9f6ca58f9e89da091a5fc2` | **INCONCLUSIVE** | Blank template; no filled E2E report is committed anywhere in `main`. |
| C8.3 | `docs/acceptance.md` | `02c3e1f60abd136a920e72b71db1772b3b4c3da5` | `7705ee266631245930f1b8161c6d86de2e4916a71eabe56b7337aa1cdb10f272` | **PASS** (runbook) | Procedures and gates, not results. |
| C8.4 | `docs/E2E-EVIDENCE-INDEX.md` | `c78e20692a95f234002fecf210a0009481207325` | `29ecc515a2e740e43ea89c6abf727816f07b58553b3b85dcf1e25d0be9c35e60` | **PASS** (index) | Per-finding PROVEN/UNPROVEN ledger; every playability proposition UNPROVEN. |
| C8.5 | `docs/FINAL-EVIDENCE-MATRIX.md` | `c99b4ded6a576f52e54f7d8ee850892add1bfb13` | `d42fb8e628be12aa72e65f46e7a0eab042ff65556b699dc2d57a1c30c9553ea1` | **PASS** (matrix) | Historical 96-cell snapshot; 2 scoped PASS cells, 0 FAIL, playability UNKNOWN in all 96; explicitly superseded for current state. |
| C8.6 | `docs/E2E-CONSOLIDATED.md` | `fd24a24b6443e45747a7e0d25e509cac1ec47e1b` | `bdb0ab5d5b49f09eafc558ced6779f26656cec358df616b237115266afb0535c` | **PASS** (review) | H3 C01–C18 table; "No playability claim passes"; documentary review, not a run. |
| C8.7 | `docs/E2E-INDEPENDENT-REVIEW.md` | `7a133186e14538173e420bfa981232f61b359a0f` | `cb5bd152a88fb2e304bf86413676d8d5cec92ae7bab95c6337b7d6fd8d3ccc73` | **PASS** (review) | Disposition "UNVERIFIED for playable E2E". |
| C8.8 | `docs/OVERALL-REVIEW.md` | `b53d406d284b78cfa9dbde03842600632397ae00` | `f228d08866af053c4ea333e763b590b3ec685c1ee48e97192717a7276d9121d7` | **PASS** (report), **INCONCLUSIVE** (live event) | Narrates CLI/Kiri + HTTP-200 smoke; self-labels "runtime and asset-delivery smoke pass, not proof that a browser rendered the game". No raw HTTP log or frame attached. |
| C8.9 | `docs/PLATFORM-MATRIX.md` | `a87472e37f93fff07635a67e9f3d983f11dd27ea` | `9923a86f358c9d20fabffa0f26eee26373b944ce1d083e4854040d9d246408c2` | **PASS** (bounded) | macOS Kiri compatibility executed locally with explicit playability boundary; Windows/Linux vendor-tier only, SteamOS UNKNOWN. Historical Kiri observations not re-run. |
| C8.10 | `docs/REVIEW-NOTES.md` | `914d1a0e8f00fbbf921e7bfb5fbe36e1acaf5d27` | `3e97677c093a4740826639023e8b468bcf96b527ab2f35c9f6c4dc6690d34132` | **PASS** (review) | R1 "no E2E pass record exists", R4 vendor-inferred Windows/Linux, R5/R6/R7 integration notes. |
| C8.11 | `docs/REPORT-INTEGRATION.md` | `536879a08b8150d77bed6e16ddfe53f9960bbc41` | `88d8de9539a6c90225643cce64d12873719df78afc2805d8c72d67f4d54339d1` | **PASS** (reconciliation) | Current closeout: Config B NES narrow PASS; SNES real-game INCONCLUSIVE; Kiri `up` timed out 180.009 s; builder diagnostic INCONCLUSIVE; PS3 BLOCKED. Python 19 passed/6 subtests (excluding script-style URL test), SDK 7/7, desktop 5/5 — contract-level only. |
| C9.1 | `docs/PS3-ADAPTER-FEASIBILITY.md` | `73cfd83325fd3e17c193fc708acf789ebf713798` | `29366a73bcab80081961a22e63589cf05513e18d36e74e37f5177e780c558a4c` | **BLOCKED** | No PS3 core, firmware, game, manifest, or image; EmulatorJS lists PSX, not PS3/RPCS3. Acceptance requires an external RPCS3 host adapter with launch+input+display evidence. |
| C9.2 | `docs/PS3-GUEST-ADJUDICATION.md` | `64aaa5bf54f2b3780e55566fc19f82eae5a65552` | `a9ed82dc32dba2a34b6cab3255e4fe9e8c2ac90d17e1f47def5ce781becd7636` | **BLOCKED** | Only Linux guest admitted by `_capability_check`; Windows/macOS/SteamOS guests rejected; PS3 not a guest or emulator target. No guest-platform PASS. |
| C9.3 | `gamecomposer.yml`, `examples/nes/gamecomposer.yml`, `examples/snes/gamecomposer.yml` | `321e188727d82dca419181c143d700a8f66febc3` | `0bd743bd…`, `3bd9ddc5…`, `c1d7c924…` | **PASS** (schema conformance) / **INCONCLUSIVE** (content) | C1.1 validates them; no manifest asserts game availability. Committed `examples/nes/green.nes` does **not** match the declared game SHA-256 `051224…` (see P1.1). |

### Control-plane tally

| Label | Artifact groups |
|---|---|
| **PASS** | Schema (C1.1–C1.5), URL source (C2.1–C2.6), CLI/Kiri + HTTP delivery (C3.1–C3.4), live desktop lifecycle (C3.5), G3 control endpoints (C3.6), SDK (C4.1–C4.2), desktop adapter (C5.1), security reviews (C7.1–C7.3), criteria/index/matrix/closeout docs (C8.1–C8.11), manifest schema conformance (C9.3) |
| **INCONCLUSIVE** | Desktop UI (C5.2), G2 builder diagnostic (C6.1–C6.2), blank E2E report (C8.2), G3 live render (C3.6), overall-review live event (C8.8), manifest game-content claim (C9.3) |
| **BLOCKED** | PS3 (C9.1), non-Linux guest OS (C9.2) |

## 4. PLAYABLE-STREAM evidence index

Every row is a *game* claim. A PASS here is narrow and host-local; it is not a Kiri `gamecompose up` PASS, not a cross-platform PASS, not gamepad/audio/save proof, and not overall NES/SNES playability.

| ID | Artifact path (all on `main`) | Exact commit SHA | Content SHA-256 | Label | Scoped claim / boundary |
|---|---|---|---|---|---|
| P1.1 | `examples/nes/PLAYABILITY-EVIDENCE.md` | `2c51c4df1fc0c27ceba2521b1921c595f6824397` | `65cee5a247cd70ef741ec4742dff0eb96249bba951008a0b36df4cca431fbc95` | **INCONCLUSIVE** | Synthetic `green.nes` palette-probe ROM: 24 frames are one solid fill; only effect of `x` is a halted synthetic palette, explicitly disqualified. No PASS manufactured. |
| P1.2 | `examples/nes/evidence/**` (24 PNGs + `rom-identity.json`) | `2c51c4df1fc0c27ceba2521b1921c595f6824397` | `41b900a0f8ab8eebf155c90a8e1354fd8f31db1311840aa979c404e133049658` (`rom-identity.json`) | **INCONCLUSIVE** | Canvas-element captures backing P1.1; no recognisable in-game frame. |
| P1.3 | `tests/e2e-nes-game/artifacts/analysis.json` | `2c51c4df1fc0c27ceba2521b1921c595f6824397` | `6442c0fe6d603f7915f4a29f6ce23321ee2802b7a33444f2eb69c8a2fb17b650` | **INCONCLUSIVE** | Frame analysis for P1.1. |
| P1.4 | `tests/e2e-nes-game/artifacts/http-verification.json`, `sessions.json` | `2c51c4df1fc0c27ceba2521b1921c595f6824397` | `efc536ab…`, `c42de369…` | **INCONCLUSIVE** | HTTP/session telemetry for P1.1. |
| P2.1 | `examples/nes/REAL-GAME-PLAYABILITY.md` | `250897e881066f106d3d5abfc5e3c3f43617c5f5` | `e2ce03c7df9e063e043cfdb8b1217682279284f7b8769dda49b42ea2a91b3689` | **PASS** (narrow, host-local) | Real pinned mike42 *8bit-table-tennis* ROM, shipped `player.html` + `jsnes.min.js`, two fresh browser sessions, held keys: genuine title → scoreboard transition (12,168 px, bbox 8,8,248,232), ball motion, score change. Explicitly NOT Kiri product path, NOT config B, NOT Linux/Windows/SteamOS/PS3, NOT gamepad/audio/save, NOT overall playability. |
| P2.2 | `examples/nes/evidence-real/table_tennis_v1.0.nes` | `250897e881066f106d3d5abfc5e3c3f43617c5f5` | `05122457672f95fcf2ee518c3f37e506617725c2d031100b1b1c8b7785068ea3` | **PASS** (asset identity) | 40,976-byte real ROM, matches the manifest pin and independent `hashlib.sha256`; `VERIFIED_REAL_GAME`. |
| P2.3 | `examples/nes/evidence-real/rom-identity.json` | `f98cded55177dda88f3aa5719493344c28e17ae2` | `0139b3e68891189ac2afb27f0d2bfabf13d8c9ae7ae2de8b3b5f5aac361009d9` | **PASS** (asset identity) | Fetch/hash verification with signed release-asset URL tokens redacted. |
| P2.4 | `examples/nes/evidence-real/session-1/**`, `session-2/**` (142 PNGs incl. raw canvas), `diagnostic/**` | `250897e881066f106d3d5abfc5e3c3f43617c5f5` | per-frame hashes in `tests/e2e-nes-real/artifacts/sessions.json` (`132bd5fa…`) | **PASS** (narrow) | Timestamped element + raw 256×240 canvas pairs, per-frame SHA-256, two fresh sessions, 0 page/console/HTTP/failed errors. Backs P2.1. |
| P2.5 | `tests/e2e-nes-real/artifacts/analysis.json`, `http-verification.json`, `sessions.json`, `server.log` | `250897e881066f106d3d5abfc5e3c3f43617c5f5` | `328dee94…`, `d01f2fd4…`, `132bd5fa…` | **PASS** (narrow) | Full machine-readable telemetry for P2.1. |
| P2.6 | `tests/e2e-nes-real/artifacts/instantaneous-press-run/**` (negative attempt) | `250897e881066f106d3d5abfc5e3c3f43617c5f5` | (raw frames/log in commit) | **INCONCLUSIVE** | Preserved negative run: instantaneous `keyboard.press()` produced 33 static title frames per session; too short for a ~16 ms NES frame. Not counted as proof. |
| P3.1 | `examples/nes/CONFIG-B-PLAYABILITY.md` | `6fc397a574d40ed51e9a45402c5b217341ad243c` | `0053d62835a58bf0c6c2892aad2daeafb87c1a2b1185880b68ca2350733e253c` | **PASS** (narrow, host-local) | New config-B manifest uses `source.path` for both emulator and real game; pre-serve path/SHA/size validation, two fresh browser sessions with held keys, 7/7 gates (`failedGates: []`). Explicitly NOT Kiri product path, NOT config A, NOT other hosts, NOT gamepad/audio/save, NOT overall playability. |
| P3.2 | `examples/nes/evidence-configb/config-b.manifest.yml` | `6fc397a574d40ed51e9a45402c5b217341ad243c` | `35c4e789640516e75caea579eb3b0676bb390af422b29f1cd2ce1df432a52263` | **PASS** (manifest pin) | `source.path` resolves to committed `jsnes.min.js` (125,207 B) and real ROM (40,976 B); no `url` key. |
| P3.3 | `examples/nes/evidence-configb/session-1/**`, `session-2/**` (132 PNGs + raw canvas) | `6fc397a574d40ed51e9a45402c5b217341ad243c` | per-frame hashes in `tests/e2e-nes-configb/artifacts/sessions.json` | **PASS** (narrow) | 33 frames per session, title → gameplay transitions, ball/score changes. Backs P3.1. |
| P3.4 | `tests/e2e-nes-configb/artifacts/gate-assessment.json` | `6fc397a574d40ed51e9a45402c5b217341ad243c` | `78ea941785b37afceeb0bcedc59cf194ae0a888165ba6bb24072c1e013d671c8` | **PASS** (7/7 gates) | G1–G7 all PASS; `verdict: PASS`, `failedGates: []`. |
| P3.5 | `tests/e2e-nes-configb/artifacts/manifest-validation.json`, `http-verification.json`, `sessions.json`, `analysis.json` | `6fc397a574d40ed51e9a45402c5b217341ad243c` | `b2436f3e…`, `9b385edf…`, `b52b99fd…`, `f23494b7…` | **PASS** (narrow) | Pre-serve validation and telemetry for P3.1. |
| P4.1 | `examples/snes/EVIDENCE.md` | `beaddd573ae952bcd65865285c723f33877ea0d2` | `8b0fbbf84305559ac4564a00ec2a533d7099b69287755fe6c1d62ea6193f7523` | **INCONCLUSIVE** | SNES R1 fallback: real Kiri `up` timed out twice (container never created); DPAD_RIGHT frame byte-identical to before (SHA `03f2007b…`); BUTTON_1 leaves permanent 2-colour blank (SHA `00de8237…`). Honest INCONCLUSIVE; supersedes earlier scoped PASS label. |
| P4.2 | `examples/snes/evidence/**` (14 PNGs, `run-2026-11-28/**`, `session.json`, `input-boundary.txt`) | `beaddd573ae952bcd65865285c723f33877ea0d2` | `c4fa58b0…` (`run-2026-11-28/summary.json`) | **INCONCLUSIVE** | Before/after frames and core-boundary logs backing P4.1; no visible in-game response to input. |
| P5.1 | `examples/snes/REAL-GAME-PLAYABILITY.md` | `a761db24be7fd4497d8d1a1944b95ad74ae22810` | `98749fad1890e770b2fb92f64bf135b509b2b5f2ae958065dae0019a6edc88f0` | **INCONCLUSIVE** | Real Pocket Bugs ROM: recognisable 14-colour pre-input frame and correct START/A input reaching the core boundary, but every post-input frame is the same 2-colour blank in both fresh sessions; "recognisable in-game frame change" gate FAILED. No PASS claimed. |
| P5.2 | `examples/snes/evidence-real/run-20261128T0749Z/**` (14 PNGs, `summary.json`, `http-verification.json`, `server-digests.json`, session JSON/logs) | `a761db24be7fd4497d8d1a1944b95ad74ae22810` | `b5981322…` (summary), `fa8b82c7…` (http), `ecb38432…` (digests) | **INCONCLUSIVE** | Timestamped frames and raw telemetry backing P5.1; blank after input. |
| P5.3 | `tests/e2e-snes-real/artifacts/**` (24 files incl. 15 diagnostic variants) | `a761db24be7fd4497d8d1a1944b95ad74ae22810` | `fa8b82c7…` (http), `d363cbfc…` (sessions) | **INCONCLUSIVE** | Exhaustive button sweep: only START/A changed the frame, both to the same blank; no recognisable frame recovered. |
| P6.1 | `tests/e2e/artifacts/report.json` (G3 browser evidence) | `97bcddf64ac5e820518b6aa1a209213fbfce4e96` | `70059d0502575a6e481946488b803d070c81c7d8afb0a750cb216bd4aecf2152` | **INCONCLUSIVE** | `playableStreamOutcome: "INCONCLUSIVE — player did not produce a usable emulator canvas"`; `canvases=0`; captures are viewport screenshots, not emulator frames. |
| P6.2 | `tests/e2e/artifacts/session-{1,2}-{before,after}.png` | `97bcddf64ac5e820518b6aa1a209213fbfce4e96` | before `6e3536d5…`, after `7eb89e91…` | **INCONCLUSIVE** | Both sessions' before/after hashes are identical across sessions; viewport captures without a canvas, excluded from playability proof. |
| P6.3 | `examples/nes/image/player.html`, `examples/snes/image/player.html`, `examples/nes/image/jsnes.min.js` | `321e188727d82dca419181c143d700a8f66febc3` | `757dd3e2…` (NES page), `574f7181…` (JSNES) | **INCONCLUSIVE** | Player source: JSNES is constructed only after a user click; `requestAnimationFrame` polling is not evidence of a rendered response. Naming a library is not playability. |
| P7.1 | `docs/PLAYER-EVIDENCE.md` | `9597f0e4d13767ae6ae17311a151912a17947cdf` | `3cec347a1c86210aa949f28537e180685196dce823d1ca63ff78e2ca92ec0e70` | **INCONCLUSIVE** | macOS headless Chrome: page loads/render and one input-correlated freeze in two sessions; self-verdict INCONCLUSIVE; no device register read, gamepad, save, or audio. |
| P8.1 | `docs/PS3-ADAPTER-FEASIBILITY.md` (playability view) | `73cfd83325fd3e17c193fc708acf789ebf713798` | `29366a73bcab80081961a22e63589cf05513e18d36e74e37f5177e780c558a4c` | **BLOCKED** | No PS3 game/core/firmware/image; no playable-stream artifact can exist until an external RPCS3 host adapter produces launch+input+display evidence. |

Note on exclusions: the four untracked SNES PNGs recorded in `docs/E2E-EVIDENCE-INDEX.md` §3 and `docs/E2E-CONSOLIDATED.md` are **not committed** at `536879a` and are therefore absent from this index. Nothing in this document treats them as evidence.

### Playable-stream tally

| Label | Claims |
|---|---|
| **PASS** (narrow host-local only) | P2.1–P2.5 (NES real game, config A local-served), P3.1–P3.5 (NES config B local-source). These are the only two earned playability PASSes in the repository, and neither is a Kiri product-path or overall-playability PASS. |
| **INCONCLUSIVE** | P1.1–P1.4 (synthetic NES), P2.6 (negative instantaneous press), P4.1–P4.2 (SNES R1), P5.1–P5.3 (SNES real game), P6.1–P6.3 (G3 browser), P7.1 (player load/render) |
| **BLOCKED** | P8.1 (PS3 playability) |

## 5. Bottom line

- **Control plane:** PASS at stated scope for schema conformance, URL-source acquisition/verification, CLI/Kiri lifecycle and byte-exact HTTP asset delivery, SDK/desktop contract wiring, and the committed reviews/indices/matrices. Two control-plane attempts are INCONCLUSIVE (Kiri builder diagnostic, G3 live stream endpoints); PS3 and non-Linux guests are BLOCKED.
- **Playable stream:** exactly two narrow, host-local PASSes (real-game NES, config-B NES), both explicitly bounded away from Kiri, other hosts, other input/audio/save surfaces, and overall playability. Every SNES report, the synthetic NES report, the G3 browser report, and the player load/render report are INCONCLUSIVE; PS3 is BLOCKED.
- **Not established anywhere:** a Kiri `gamecompose up` product-path PASS (container-create is wedged; `up` attempts timed out at 240 s and 180.009 s), any Linux/Windows/SteamOS host PASS, a PS3 PASS, a filled E2E report with a fresh-session repeat, gamepad/audio/save/reconnect/blur evidence, or overall NES/SNES playability. No static check, HTTP 200, mocked test, served page, container start, or identical/blank PNG has been upgraded to a PASS.
- **No push, merge, deploy, Kiri/container/daemon action, or change to any other artifact was performed by this index.**

## 6. Reproduction

Run from this repository root at `536879a08b8150d77bed6e16ddfe53f9960bbc41`:

```sh
git rev-parse HEAD                         # 536879a08b8150d77bed6e16ddfe53f9960bbc41
git log -1 --format='%H %s' HEAD

# Exact commit SHA for any indexed path
git log -1 --format='%H' main -- tests/schema/validation-run.log          # c152507c...
git log -1 --format='%H' main -- tests/url-source/EVIDENCE.md             # 931906ad...
git log -1 --format='%H' main -- tests/cli/evidence/SUMMARY.20261128T035131Z.md  # f833ee75...
git log -1 --format='%H' main -- examples/nes/REAL-GAME-PLAYABILITY.md     # 250897e8...
git log -1 --format='%H' main -- examples/nes/CONFIG-B-PLAYABILITY.md      # 6fc397a5...
git log -1 --format='%H' main -- examples/snes/REAL-GAME-PLAYABILITY.md    # a761db24...
git log -1 --format='%H' main -- docs/PS3-ADAPTER-FEASIBILITY.md           # 73cfd833...

# Content SHA-256 of any indexed blob
git show main:tests/schema/validation-run.log | shasum -a 256
git show main:examples/nes/evidence-real/table_tennis_v1.0.nes | shasum -a 256   # 05122457...
git show main:tests/e2e/artifacts/report.json | shasum -a 256                    # 70059d05...

# Confirm the two narrow playability PASSes are self-bounded
git show main:examples/nes/REAL-GAME-PLAYABILITY.md | grep -n -i 'NOT a Kiri\|narrow'
git show main:examples/nes/CONFIG-B-PLAYABILITY.md | grep -n -i 'NOT a Kiri\|narrow'

# Confirm no filled E2E report and no fabricated PASS
git show main:tests/e2e-strategy/REPORT_TEMPLATE.md | head -20
git grep -n -i 'status.*INCONCLUSIVE' main -- tests/e2e/artifacts/report.json
git show main:examples/snes/REAL-GAME-PLAYABILITY.md | grep -n -i 'INCONCLUSIVE\|no playability PASS'
```
