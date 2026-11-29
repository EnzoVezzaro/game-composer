# Handoff: item 173, desktop action audit + any number of sandboxes

**Project:** game-composer · **Item:** 173 · **Worktree:** `/Users/mac/orca/workspaces/game-composer/gc-multi-173`
**Branch:** `EnzoVezzaro/gc-multi-173` · **Base:** `origin/main` @ `161322c` · **HEAD before this file:** `0cd2db4`
**Scope:** local commits only. No push or merge; the CEO verifies and merges. Only create/stop/remove containers your own runs create through Game Composer. Do not restart the Kiri daemon or touch other containers (11 `gc-*` containers from other worktrees are running; leave them alone). No outward posts.

## 1. Goal and what the owner asked for

Owner report: "I'm not sure all the actions in the desktop app do what they are supposed to. It seems I can run only one sandbox. I should be able to run any amount, like Docker."

1. **Audit every desktop action in the real app.** Write `desktop/docs/action-audit-173.md` as a table: action | expected | observed | evidence | fixed in commit / why not.
2. **Any number of sandboxes at once.** Several projects open; Sandboxes view lists all of them grouped by project; the same template can run again as an independent instance; host ports never collide; Down/Stop on one instance never affects another; the list survives an app restart (read from Kiri). CLI `gamecompose` must match the desktop.

## 2. Done and verified

### Commits (oldest first)
| SHA | What |
|---|---|
| `186149f` | Runtime instances: `gamecomposer/instances.py`, `runtime.py`, `api.py`, `cli.py`, `sdk.py`; tests `tests/instances/` (fake Kiri). Readiness always probes once (fixed a pre-existing flaky test). `.gamecomposer/` ignored. |
| `66aad1e` | SDK `LifecycleOptions.services/instance/newInstance`, `InstanceRecord` type; `sdk/dist` rebuilt. |
| `3870619` | Desktop multi-project / multi-instance: `main.cjs`, `preload.cjs`, `python-api-bridge.cjs`, `sandbox-model.js` (rewritten), `renderer.js` (sandbox section rewritten), `index.html`, `styles.css`, tests. |
| `e170c05` | Fix a `destroyed` listener leak per lifecycle request (seen as `MaxListenersExceededWarning` in the real app); toolbar summary notice; "1 instance" plural. |
| `4995ffb` | WIP: evidence screenshots, `kiri ps` logs, evidence scripts in `desktop/scripts/evidence-173/`. |
| `0cd2db4` | Trailing blank line (diff --check). |

### Checks at `0cd2db4` (all run, all green)
- `.venv/bin/python -m pytest tests --ignore=tests/url-source/test_url_source.py -q` → **122 passed**, 11 subtests
- `cd desktop && npm test` → **100 pass, 0 fail**; `npm run check` → OK
- `cd sdk && npm test` → **18 pass, 0 fail**
- `git diff --check origin/main..HEAD` → clean

### Design decisions (keep these)
- **Instance id** `[a-z0-9]{1,16}`. `"1"` is the default. `up --new` allocates the smallest free positive integer (`instances.allocate`).
- **Container names:** instance 1 keeps the legacy `gc-<project>-<service>`, so containers created before this change are still managed. Other instances use `gc-<project>_<id>-<service>`. `_` can't appear in a project id or an instance id, so names never collide (the suggested `gc-<hash>-<svc>-<n>` collides with a service called `nes-2`).
- **Labels are the source of truth:** `gamecomposer.managed/project/instance/service/manifest/name/template` (+ existing `config` fingerprint). Legacy containers without an instance label report `instance: "1"` and `manifest: null`.
- **Ports:** already `--publish 127.0.0.1::<containerPort>`, so Kiri assigns a free host port per container. Nothing to allocate. The UI shows the real URL from Kiri and labels the manifest port "container :8080".
- **Storage:** instance 1 uses the manifest paths. Others use `<project>/.gamecomposer/instances/<id>/<declared path>`, so two copies never share a save file.
- **Selection:** only `up` pulls in `depends_on`. `status/logs/stop/down` act on exactly the named services. This fixed a real bug: Stop on snes in console-duo also stopped nes.
- **Listing:** `gamecompose ls [--json]` / `api.execute(None, "ls")` / `runtime.list_all()` returns one JSON record per container for every project (schema = `InstanceRecord` in `sdk/src/lifecycle.ts` and the module docstring of `gamecomposer/instances.py`). `execute(path, "instances")` does the same for one project.
- **Desktop:** `projects` Map in main, keyed by manifest path. Every `lifecycle:run`/`cancel` carries `configPath` + `instance` | `newInstance`. The request key is window+project+instance+operation+services, so requests never cancel each other. The renderer rebuilds rows from `sandboxes:list` (Kiri) and keeps only pending/logs/last-action per row key `"<configPath>#<instance>#<service>"`. On startup it reopens every manifest found in the listing (`project:restore`, allowed only for listed manifests). Containers of projects not open here are listed read-only under "Other Game Composer sandboxes in Kiri". `projectIdFor` in main matches the Python id (tested).
- **Coordination with item 174** (gc-wizard-174, builds on this after merge): it attaches a name and description per instance. Keep identity = (project, instance, service, manifest, template) and the `ls` record shape stable; document it in `docs/instances.md` (not written yet, see below).

### Real-app evidence already collected (`desktop/docs/screenshots/173/`)
- Baseline bugs (old code): `base-02-duo-replaces-01.png` (opening a 2nd template replaced the 1st in the UI while it kept running in Kiri). Stop snes also stopped nes, which was verified in `kiri ps -a` during the run (no valid screenshot; the capture was stale).
- New code: `new-01` (Kiri listing with no project open; other workers' containers read-only), `new-02` (two projects open), `new-04-three-running.png` (01 #1, 01 #2, 06 #1 running together), `new-05-after-restart.png` (app restarted, "Reopened 2 projects", same 3 instances), `new-06` (logs per instance), `new-07` (Stop #1, others running), `new-08` → `new-10` + `kiri-ps-01..03.txt` (Down nes #2 by row, then snes #1 by instance; others kept running each time), `new-11-error-panel.png` (template 05 fails; Retry and Copy details worked), `new-12` (Up all), `new-13` (Down all → 0 instances).
- Players: `player-snes-06-instance1.png` shows Pocket Bugs running. `player-nes-01-instance1/2.png` show 8-Bit Table Tennis. **But the two NES files are byte-identical** (same deterministic title frame), so they don't prove two instances. Re-capture them (see §3).
- All containers I created were removed. `kiri ps -a` shows no `60bfb2`/`0ee78a`/`40ebf7`/`gc-*_*` names.

### Actions audited (observations to put in the audit table)
| Action | Result in real app (new code) |
|---|---|
| Project nav / Sandboxes nav | OK |
| Template card | OK; adds a project. Card shows "Open"; clicking an open card switches to Sandboxes. **Fixed** (old: replaced the open project) in `3870619`. |
| Open file… | **Not exercised live**: the native dialog would pop over the user's screen from an offscreen window. Covered by `desktop-functionality` tests. |
| Refresh status | OK; reads `gamecompose ls`, works with no project open |
| Up all / Stop all / Down all | OK; one request per instance, in parallel; summary notice (`e170c05`) |
| Instance Up/Stop/Down | OK (new) |
| New instance | OK (new); creates `#2`, own port |
| Close | OK (new); hides the project, containers keep running |
| Row Up / Stop / Logs / Down | OK per instance. **Fixed**: Stop snes no longer stops nes (`186149f`); logs are per instance. |
| Cancel | Covered by unit tests (`ui-ux` + main cancel-isolation test); not caught live because `up` finishes in about 1 s with cached images |
| Retry / Copy details | OK (template 05 error) |
| Refresh logs | OK |
| Python chip | OK (re-checks runtime, switches to Project) |
| Player URL link | **Not clicked live**: it opens the user's default browser. The loopback-only handler is unit-tested. Players were captured offscreen. |
| Keyboard: rail arrows, row arrows, Tab | OK |
| Restart survival | OK (`new-05`) |
| Template 05 "NES No Network" | **Still broken, not fixed**: network `none` + browser player can never start (capability check). Template/product decision, out of scope. |
| Error code for runtime errors | Minor: `RuntimeError_` doesn't match the bridge's error-line regex (needs `Error`/`Exception` suffix), so the code is `PYTHON_API_LIFECYCLE_FAILED` rather than `OPERATION_FAILED`. Not fixed. |
| Old: background log polling re-rendered every 4 s once logs exceeded 20k chars | **Fixed** in `3870619` (`sandbox-model.js` compares the capped tail) |
| Old: `destroyed` listener per request leaked | **Fixed** `e170c05` |

## 3. In progress and left, in order

1. **Re-capture the NES player screenshots with the URL visible.** Up two instances via CLI: `.venv/bin/gamecompose --no-open -f templates/01-nes-url-homebrew/gamecomposer.yml up` and `... --new up`. Then run `desktop/node_modules/.bin/electron desktop/scripts/evidence-173/capture-player.cjs <url> <abs-out.png> Play 4000`. Add a URL banner first (the sed to inject one did not apply; edit `capture-player.cjs` to append a fixed div with `location.href` before `capturePage`). Optionally press Start/serve so the frames differ. Then `-i 2 down` and `down`.
2. **Write `desktop/docs/action-audit-173.md`** from the table above (columns: action, expected, observed, evidence, fixed in commit / why not). Counts: OK ≈ 17, fixed 5 (template replace, stop-dependency, log re-render, listener leak, toolbar notice/plural), still broken 2 (template 05, error-code mapping), not exercised live 3 (Open file, player link, live Cancel).
3. **Write `docs/instances.md`** (for item 174): identity, naming, labels, storage, `ls` record schema (copy from `instances.py` docstring and `InstanceRecord`), CLI examples (`up --new`, `-i 2 down`, `ls --json`), and a race note: two concurrent `--new` calls can pick the same id; the desktop disables New instance while one is pending.
4. **Update docs:** `README.md` CLI usage line (around line 77: add `[--instance ID] [--new] … ls [--json]`; `stop/logs` act on exactly the named services). Add a short multi-sandbox section to `desktop/README.md`.
5. Re-run all checks (§4), commit, report to the coordinator: branch, SHAs, audit counts, test counts, screenshot paths, and what is unverified (live Cancel, Open file, player link click, and that AX-driven clicks went stale; see below).

## 4. How to run

```sh
cd /Users/mac/orca/workspaces/game-composer/gc-multi-173
uv venv .venv && uv pip install -p .venv -e . pytest      # already done
(cd sdk && npm ci) ; (cd desktop && npm ci)               # already done
# app (my runs used a DevTools port for reliable DOM reads/screenshots):
cd desktop && PATH="$PWD/../.venv/bin:$PATH" GAMECOMPOSER_PYTHON="$PWD/../.venv/bin/python" ./node_modules/.bin/electron . --remote-debugging-port=9333
# read UI / screenshot / click with real input events:
node desktop/scripts/evidence-173/cdp.mjs eval "document.querySelector('#sandbox-notice').innerText"
node desktop/scripts/evidence-173/cdp.mjs shot /abs/out.png
node desktop/scripts/evidence-173/cdp.mjs click "label:Down nes #2 in nes-url-homebrew"   # or a CSS selector
# checks
.venv/bin/python -m pytest tests --ignore=tests/url-source/test_url_source.py -q
(cd desktop && npm test && npm run check) ; (cd sdk && npm test) ; git diff --check origin/main..HEAD
```

**Computer-use caveat:** `orca computer` clicks by `--element-index` work, but this Electron window often sits on another Space ("offscreen"). Its accessibility tree and screenshots then go stale for a long time, and pointer clicks are refused without `--restore-window` (needs the owner's OK). The main flow (open templates, Up, New instance, Logs, Stop, Up, Down) was clicked through `orca computer`, with the state verified in the live DOM via CDP and in `kiri ps`. Error/keyboard/toolbar steps used CDP `Input.dispatchMouseEvent`/`dispatchKeyEvent` in the same real app. Say this in the audit. Use `--max-elements 800` with get-app-state, or rows get cut off.

## 5. Known failing tests

None at `0cd2db4`. The previously flaky `tests/configs/test_player_port_and_readiness.py::test_strict_readiness_fails_with_stage_and_transport_error` (failed on the untouched base under load) is fixed by the "probe at least once" change in `186149f`.

## 6. Acceptance still to prove or report
- [x] ≥3 sandboxes at once (two templates + same NES template twice): `new-04`, `kiri-ps-01-three-running.txt`
- [x] Down each individually, others keep running: `new-09`, `new-10`, `kiri-ps-02/03`
- [x] Restart survival: `new-05`
- [x] Cleanup of every container created
- [ ] Player screenshots that clearly show each NES instance (re-capture, §3.1); SNES done
- [ ] `desktop/docs/action-audit-173.md`
- [ ] `docs/instances.md` + README/CLI docs
- [x] Tests/check/diff-check green (re-run after doc commits); no secrets; no commercial ROMs (only the existing homebrew URLs)
