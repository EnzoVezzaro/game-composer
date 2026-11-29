# Integration Swarm — H6 Audit

Point-in-time audit of whether every worker branch commit is accounted for in `main`.
This document is the only file owned by swarm task H6; no other file was changed by this audit.

## Scope and method

- Snapshot taken **2026-11-28T12:18:07Z** (`2026-11-28 07:18 -0500`).
- `main` = `536879a08b8150d77bed6e16ddfe53f9960bbc41` ("docs: record current Game Composer closeout").
- Integration base = `321e188727d82dca419181c143d700a8f66febc3` ("feat: integrate Game Composer runtime and examples").
- Population: all 51 local `refs/heads/` worker branches (excluding `main`).
- Tests applied to each branch tip:
  1. **Ancestry** — `git merge-base --is-ancestor <tip> main` (present in `main` by SHA).
  2. **Content equivalence** — `git diff-tree -p <tip>^ <tip> | git patch-id --stable`, matched against the patch-ids of all 58 non-merge commits in `main`.
- A tip that is not an ancestor but whose patch-id matches a commit in `main` is a **stale ref**: its content landed in `main`, but the branch still points at the pre-integration SHA.
- A tip with no ancestor relationship and no patch-id match in `main` is a **net-unique change**.
- Read-only operations only: no merge, no force-push, no history rewrite, no ref deletion, no commit to any branch other than this document's own commit.

## Verification summary

| Result | Worker branch tips | Meaning |
| --- | --- | --- |
| Ancestor of `main` | 42 | Commit is in `main` by SHA — content equivalent by definition |
| Not an ancestor, patch-id matches `main` | 3 | Content equivalent; branch ref is stale |
| Not an ancestor, no patch-id match | 6 | Net-unique content (see below) |
| **Total** | **51** | |

Conclusion: **every worker commit from the closeout integration wave is content-equivalent to `main`** — 42 directly and 3 via patch-id equivalence. The 6 remaining tips are not integration leftovers: 1 is a pre-existing probe that was never integrated, and 5 are fresh deliverables from sibling swarm workers that were committed minutes before the snapshot.

## The three stale refs

Each ref still points at the worker's original (pre-integration) commit; the identical patch was integrated into `main` under a different SHA, created by an integration merge.

| Stale ref | Stale tip (SHA / subject) | Patch-id (stable) | Equivalent commit in `main` |
| --- | --- | --- | --- |
| `EnzoVezzaro/gc2-codex-desktop` | `bad08db59051955b73c5848a81d3c171fcd37b3e` — "test: verify live Kiri desktop lifecycle" | `70da0900f3fb5c9fe6cb027ed68a7b0981aaa760` | `f6ce65f169f5a683f37a70e175b7fd65ba9daaed` — same subject |
| `EnzoVezzaro/gc2-codex-review` | `5312160d755b3648a31d8575d2f8f0f04e7c6eef` — "docs: adjudicate PS3 and guest OS targets" | `3fa08de57cc6518967d711aba5b3cf1e7448e7c7` | `64aaa5bf54f2b3780e55566fc19f82eae5a65552` — same subject |
| `EnzoVezzaro/gc2-hy4-evidence` | `08176defbe4538f7d819c1b358a9ec0cdb636aff` — "docs: add final honest evidence matrix (2 configs x hosts x platforms x surfaces)" | `33b0bb70bf7c51a7f3026a29d004033baaba8c43` | `9e081a89c7381e1725ce5d9c60aea38cc20b4e26` — same subject |

Notes:

- The full trees are not identical (each stale tip and its `main` counterpart have different parents, so 102/116/116 paths differ in a direct tree diff). **Patch-id equality is the correct equivalence test here**, and it holds for all three.
- These three refs are stale, not missing work. Advancing or deleting them would be a separate, explicitly authorised ref-maintenance action; this audit did not do it.

## Net-unique changes

Six tips have no patch-id match in `main`. One predates this audit and is an integration leftover; five are concurrent sibling-worker deliverables created between 07:14 and 07:17 -0500, i.e. minutes before the snapshot.

| Commit (SHA / subject) | Ref | Only file added | Assessment |
| --- | --- | --- | --- |
| `54b7d1e40b5618ef5f6b21d154c34330943ecdb4` — "docs: add swarm Claude probe C1" | `EnzoVezzaro/gc2-codex-secreview` | `docs/SWARM-CLAUDE-PROBE.md` (1 line) | **Genuine integration leftover.** Added 07:14:10 -0500, never merged into `main`; the file is absent from `main`. Low-risk probe marker, but it is the only worker content from the closeout wave that did not land. |
| `4eba0baa8254371e2ebc1aba84e797eaedf457d4` — "docs: reconcile swarm docs with main 536879a (H1)" | `EnzoVezzaro/gc-hy4-docs` | `docs/DOCS-SWARM.md` (77 lines) | Sibling H1 deliverable, committed 07:17:23 -0500. Expected new work, not an integration loss. |
| `7bac623b78a72466ae4f4473118aa637e805eb16` — "docs: add SWARM H7 schema/interface reconciliation spec" | `EnzoVezzaro/gc2-hy4-spec` | `specs/SPEC-SWARM.md` (105 lines) | Sibling H7 deliverable, committed 07:16:56 -0500. Expected new work, not an integration loss. |
| `73c31c02c284a81e3711cccd658c22b4b76e58df` — "test(snes-swarm): audit host-local INCONCLUSIVE evidence; identify missing display proof" | `EnzoVezzaro/gc-hy4-schema` | `tests/snes-swarm/AUDIT.md` (101 lines) | Sibling SNES-swarm deliverable, committed 07:16:44 -0500. Expected new work. |
| `4b67e85414929c2490f737d80632f880db4c0aca` — "test(player): review input correlation evidence" | `EnzoVezzaro/gc-closeout-g3-c99b4de` | `tests/player-swarm/REVIEW.md` (24 lines) | Sibling player-swarm deliverable, committed 07:16:39 -0500. Expected new work. |
| `8677f03372e60be1a4776b6b4b8b67e21efc9342` — "docs: add platform swarm host/guest OS separation" | `EnzoVezzaro/gc-hy4-platform` | `docs/PLATFORM-SWARM.md` (66 lines) | Sibling platform-swarm deliverable, committed 07:16:35 -0500. Expected new work. |

Because sibling workers were still committing while this snapshot was taken, this table is a point-in-time result. Re-run the commands below to refresh it.

## Non-goals / actions explicitly not taken

- No merge commit was created.
- No force-push, ref deletion, or history rewrite.
- No stale ref was advanced to its `main` equivalent.
- No sibling worker's file was edited; this task's only file is `docs/INTEGRATION-SWARM.md`.
- `refs/stash` (`stash@{0}: On main: superseded readiness patch included in closeout integration`, dangling commit `cf8d78f`) is a stash artifact, not a worker branch, and is excluded from the population.

## Reproduce

```sh
# 1. Map patch-ids of every non-merge commit in main
for c in $(git rev-list --no-merges main); do
  pid=$(git diff-tree -p "$c" | git patch-id --stable | awk '{print $1}')
  echo "$pid $(git rev-parse --short "$c")"
done

# 2. For a worker branch tip: ancestry and patch-id
git merge-base --is-ancestor <ref> main && echo IN_MAIN || echo NOT_IN_MAIN
git diff-tree -p <ref>^ <ref> | git patch-id --stable

# 3. Confirm a stale ref's content is present in main
git show --stat <stale-tip>          # the patch
git show --stat <main-equivalent>    # identical patch, different SHA
```
