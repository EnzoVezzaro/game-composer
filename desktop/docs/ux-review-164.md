# Desktop UI/UX review — item 164

Base: `main` at `526f5b2`. Reviewed from the launched Electron app, not from the code alone.

## How the review was run

- **Before:** the app as shipped on `526f5b2`, driven by `scripts/capture.cjs`. `npm start` opened no window at all (finding 1), so the before shots come from the same renderer, preload and IPC handlers loaded by that harness.
- **After:** `scripts/qa-launch.cjs` boots the real app: renderer, preload, IPC handlers, Python bridge and SDK. `config`, `status` and `logs` go to the real Python API and the real local Kiri (read-only `container inspect` / `logs`). `up`, `stop` and `down` are refused by the launcher with the exact message `gamecomposer/runtime.py` raises when Kiri is missing. That keeps the Kiri-unavailable error path real UI while never creating, starting or stopping a container (out of scope for this item).
- **Keyboard and accessibility:** walked with `orca computer` (accessibility tree plus key presses into the running window): Tab order, Enter on a template, arrow keys between sandbox rows, focus after re-renders.
- **Sizes:** 1280×800 and the 640 px minimum width. Screenshots are in `docs/screenshots/164/`.

Severity: **Critical** blocks the product, **High** breaks a main flow or misleads, **Medium** hurts clarity or density, **Low** is polish.

## Findings

| # | Severity | Finding | Evidence | Fix |
|---|---|---|---|---|
| 1 | Critical | `npm start` opens **no window**. `main.cjs` booted under `require.main === module`, which Electron never sets. | probe: `require.main === module` → `false` under Electron | Electron boot moved to `src/app.cjs` (now `package.json#main`). `main.cjs` only exports handlers, so tests can still require it. |
| 2 | Critical | There was no way to open a project from the UI. The `project:open` IPC existed, but no control called it. | `before-01-home-1280.png`, `before-02-home-640.png` | New **Project** view: an **Open file…** button plus the template list (finding 5). |
| 3 | High | **Run lifecycle** sent no operation and showed a raw `Error invoking remote method 'lifecycle:run': Error: Unsupported lifecycle operation: undefined`. | `before-03-run-error-1280.png`, `before-04-run-error-640.png` | Replaced by explicit actions: Refresh status, Up/Stop/Down all, and Up/Stop/Logs/Down per sandbox. The Electron IPC prefix is stripped from every message. |
| 4 | High | Without `GAMECOMPOSER_PYTHON`, the bridge used system `python3`, which lacks `jsonschema`. The describe call failed with a raw `ManifestError` (and the repo's own desktop test failed). | baseline `npm test`: 46/47 | `src/python-locator.cjs` probes `GAMECOMPOSER_PYTHON`, then the repo `.venv`, then `python3`/`python`, importing `yaml`, `jsonschema` and `gamecomposer`. If none is complete, one banner names the interpreter, the missing package and the exact command (`cd "<repo>" && uv venv && uv pip install -e .`, or venv + pip when `uv` is absent), with Copy and **Check again** buttons. Templates and Open file stay disabled until that is fixed, so the person sees one message, not a second error. `after-03-missing-python-deps-1280.png` / `-640.png` (real locator with `.venv` and `GAMECOMPOSER_PYTHON` ignored). |
| 5 | High | Templates could only be opened through a file path. | — | All 10 templates are listed from `templates/README.md`: number, name, one-line description and platform tags. Opening goes by template id only, never a renderer-supplied path. `after-01-project-templates-1280.png` / `-640.png`, `after-02-project-with-open-template-1280.png` |
| 6 | High | The Kiri-unavailable error was generic ("Check that the project and Python API are available") and repeated the operation twice. | — | Errors show a title, a next step and the raw detail plus code. Known causes (Kiri missing, Kiri not responding, missing Python packages, no container yet, digest mismatch, timeout) have their own wording. Only the affected row turns **Error**, and the action stays usable for a retry. `after-06-up-kiri-unavailable-1280.png` / `-640.png` |
| 7 | High | The UI implied state it did not have: green "LOCAL SHELL" and "Adapter boundary ready" dots next to "SDK CONNECTION OFFLINE", and six lifecycle "phases" the runner never reports. | `before-01-home-1280.png` | All decorative status removed. The runtime chip comes from a real interpreter probe. Sandbox status comes only from a real `status` result, starts as **Unknown**, and `up` returning is shown as **Starting** until a status check says otherwise. |
| 8 | Medium | Placeholder and filler: the "Your next world starts here." hero, a fake code preview with traffic-light dots, "Waiting for the contract adapter", and a disabled "Build history" button with no feature behind it. | `before-01-home-1280.png` | Removed. Each view opens with its task: "Open a project" or "Sandboxes". |
| 9 | Medium | At 640 px the whole first screen was the hero; the only action sat below the fold. | `before-02-home-640.png` | The rail becomes a top bar, templates come first, and the sandbox table becomes one card per sandbox with labelled fields. Toolbar buttons go full width. |
| 10 | Medium | No view of what a manifest actually runs. | — | New **Sandboxes** view: a summary strip (count by status), a dense table (name, console and game, status pill, CPU/RAM from `resources`, port or URL, health, last action, row actions) and a detail panel (config plus log tail). `after-05-sandboxes-real-status-1280.png` / `-640.png` shows real Kiri status for template 10 (`absent` → Stopped / "Not created yet"). |
| 11 | Medium | Logs for a sandbox that was never created showed a daemon error. | — | Titled "This sandbox has no container yet", with the next step. `after-07-logs-real-kiri-1280.png` (real Kiri). |
| 12 | Medium | Found during the computer-use walk: following logs every 4 s marked the row busy, which disabled its buttons and dropped keyboard focus. The player-URL button also had no focus key. | accessibility tree showed "No UI element is currently focused" after Tab | Log follow runs quietly: it does not disable controls, skips the render when the logs are unchanged, and never touches "last action". Rebuilt lists put focus back on the same logical control. Verified again: Tab goes rail → runtime chip → toolbar → each row's select, URL, Up/Stop/Logs/Down. Down arrow moves selection and focus to the next row. `after-08-keyboard-arrow-select-computer-use.png` |
| 13 | Low | Opening a project left focus on the clicked button, which then vanished with its view. | — | Focus moves to the new view's heading (`tabindex="-1"`, no ring). |
| 14 | Low | The player placeholder ("UNVERIFIED UNTIL LAUNCH") promised a surface that does not exist. | `before-03-run-error-1280.png` | Replaced by the URL that `status` reports. It opens in the system browser, loopback only, and gets a real health probe (loopback HTTP GET with a 2 s timeout → responding / HTTP nnn / no response). |
| 16 | Medium | No way to cancel a request that hangs, and no recovery action on an error (ported from the Opus audit, #3 and #6). | — | While a row action is in flight, its button becomes **Cancel**, which aborts that exact request through a new `lifecycle:cancel` IPC. A cancelled request leaves the row **Unknown** ("cancelled; status not checked"), never Error or Running. The error panel gains **Retry** (same action, same sandboxes) and **Copy details**. The log tail is `aria-live="off"`, so the status line is the only polite live region. Platform tags are 11 px. `after-06-up-kiri-unavailable-1280.png` |
| 15 | Low | Hardening found along the way. | — | `sandbox: true`; `window.open` and navigation denied; template ids and service names validated before they reach `argv`; `openExternal` and the health probe limited to loopback URLs. |

## Input: Opus source audit (`8d17b2b`)

A parallel session audited `526f5b2` from source only, without launching the app (`docs/UX-REVIEW-OPUS.md`). It also pushed a competing services-first UI and a second fox logo (`2e2245b`, `6cf7212`). By owner decision, this branch's launched implementation is the base. The competing UI, its tests (`test/ui-ux-opus.test.cjs`), its logo (`assets/game-composer-logo.svg`, `assets/README.md`) and the audit file were removed so no duplicate or contradicting implementation remains. `test/logo.test.cjs` now checks the single brand set in `assets/brand/`. Each audit defect, and where this branch covers it:

| Opus # | Defect | Covered by |
|---|---|---|
| 1 | Run sends no operation | Finding 3: explicit per-operation buttons. Ported test `test/preload-contract.test.cjs` drives `renderer.js` through the real `preload.cjs` and the real `main.cjs` handlers, and asserts every `lifecycle:run` payload's `operation` is in `LIFECYCLE_OPERATIONS`. |
| 2 | Nothing calls `openProject` | Finding 2 and finding 5: Open file… plus the template list. A cancelled dialog returns to the Project view without an error. |
| 3 | Error codes lost over IPC; no recovery actions | Errors carry a `[CODE]` prefix that the renderer parses; the IPC wrapper is stripped. Title, next step, Retry and Copy details (findings 6 and 16). Missing deps get a Copy-command banner (finding 4). |
| 4 | Six-phase stepper vs one reported phase | Stepper removed. Per-sandbox status comes only from real `status` results (finding 7). |
| 5 | Success output discarded | `status` output drives the rows, `logs` output fills the log tail, and every action writes a timestamped notice (finding 10). |
| 6 | No sandbox list, no Cancel | Sandboxes view (finding 10) and Cancel (finding 16). |
| 7 | Status colours contradict text | One status palette (unknown grey, starting amber, running green, stopped blue-grey, error red), always next to a text label. Decorative dots removed (finding 7). |
| 8 | Primary action below the fold at 640×560 | Measured in the real window at 640×560: **Open file…** ends at y=228 and the first template at y=342, with a 560 px viewport. `after-10-project-min-window-640x560.png` |
| 9 | Noisy live regions, tiny labels | One polite status line. Log tail `aria-live="off"`. Error panels use `role="alert"` and only appear on failure. Labels are at least 11 px. The breadcrumb is plain text in a `<p>`, with no `aria-label` on role-less divs. |
| 10 | No brand mark; internal wording | Fox-in-a-crate mark in the header, favicon, window and Dock icon. Copy rewritten around tasks ("Open a project", "Python setup needed", "Not created yet"). |

## Not changed, noted

- `logs` for `snes` also reads `nes`, because the runtime orders dependencies first (`core.order`), so a missing `nes` container fails the `snes` request (see `after-07`). That is runtime behaviour, outside this desktop item.
- **Running state is simulated in one screenshot only:** `after-09-sandboxes-SIMULATED-running-*.png` uses `GC_QA_SIMULATED_STATUS=1`, which returns fixed `status`/`logs` text. It shows the layout of a running row (URL link, health, log follow). It is not evidence that a sandbox ran.
- The native **Open file…** dialog is covered by unit tests with a fake dialog. It was not driven in the real window.

## Screenshots

| Screen | Before | After |
|---|---|---|
| First screen | `before-01-home-1280.png`, `before-02-home-640.png` | `after-01-project-templates-1280.png`, `after-01-project-templates-640.png` |
| Run / action error | `before-03-run-error-1280.png`, `before-04-run-error-640.png` | `after-06-up-kiri-unavailable-1280.png`, `after-06-up-kiri-unavailable-640.png` |
| Missing Python deps | (raw error, no screen) | `after-03-missing-python-deps-1280.png`, `after-03-missing-python-deps-640.png` |
| Sandboxes | (did not exist) | `after-05-sandboxes-real-status-1280.png`, `after-05-sandboxes-real-status-640.png`, `after-07-logs-real-kiri-1280.png`, `after-09-sandboxes-SIMULATED-running-1280.png`, `after-09-sandboxes-SIMULATED-running-640.png` |
| Project with a template open | — | `after-02-project-with-open-template-1280.png` |
| Minimum window 640×560 | — | `after-10-project-min-window-640x560.png` |
| Keyboard | — | `after-08-keyboard-arrow-select-computer-use.png` |

Re-create them with:

```sh
cd desktop
npx electron scripts/capture.cjs docs/screenshots/164 <steps.cjs>   # steps module: see scripts/capture.cjs
npx electron scripts/qa-launch.cjs                                  # guarded app for manual or computer-use walks
```
