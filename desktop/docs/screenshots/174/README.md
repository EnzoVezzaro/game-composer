# Item 174 — real Electron app acceptance (gc-174-accept)

Authorization: owner-approved bounded action (item 174 event `e1985`); restated as granted, not re-asked.
Worktree `gc-174-accept`, branch `gc-174-accept`, base `2ac5c4e`. Item 174 code was already merged on
main (`c5ca735`, `2755bb6`); **no feature code was rewritten**. Commits here add evidence only.

## Method

Real Electron app launched from `desktop/` with `GAMECOMPOSER_PYTHON` set to the repo `.venv` and
`GAMECOMPOSER_DATA_DIR` / `GAMECOMPOSER_CACHE_DIR` set to an isolated temp directory. The app window
was operated with `orca computer` (accessibility tree + ScreenCaptureKit screenshots); `--restore-window`
was used only for the native ROM picker and the native `<select>`, under the owner's explicit permission.
Screenshots are unretouched 1280×800 captures at scale 1.

ROM: `templates/02-nes-local-homebrew/assets/void-lancer-v1.0.0.nes`, MIT
(`VOID-LANCER-LICENSE`, "VOID LANCER contributors"), SHA-256
`5eb801aca68131a3d17fa82d8901d46f6098b878d1e00cd1c47d00c001c2405a` — matches the generated manifest.

## Verdict per acceptance step

| Step | Verdict | Evidence |
| --- | --- | --- |
| Integrated registry/catalog from remote registry | PASS | `01-registry-catalog.png` — 17 pinned entries (10 templates, 2 consoles, 2 games, 3 controllers); registry reported `state: online`. |
| Search + kind filter | PASS | `02-registry-search-filter.png` — query `nes`, filter `Consoles`, two console cards remain. |
| Pick a template and PREVIEW, nothing created | PASS | `03-template-preview-readonly.png` — "NES local homebrew" read-only manifest; isolated data dir had no `sandboxes/` and Kiri still had the baseline 9 `gc-*` containers. |
| Wizard step 1 Source (local ROM via native picker) | PASS | `04-wizard-step1-source.png`, `05-wizard-local-rom-selected.png` — picker chose VOID LANCER; app detected title `void-lancer-v1.0.0`, console `JSNES (NES)`, controller `NES-style pad`. |
| Wizard step 2 Name + description | PASS | `06-wizard-step2-name-description.png` — name `gc174 acceptance void lancer`, description stored verbatim. |
| Wizard step 3 Configure (schema-driven) | PASS | `07-wizard-step3-configure.png` — fields rendered from `specs/game-compose.schema.json` v0.2. |
| Wizard step 4 Manifest, editable + live validation | PASS | `08-wizard-step4-manifest.png`, `09-manifest-validation-error.png` (malformed YAML → inline `<yaml>` error), `10-manifest-valid.png` ("Manifest is valid" after repair). |
| Guided navigation (persistent stepper, back, one primary action) | PASS | Stepper visible in `04`–`11`; Back disabled on step 1, Cancel/Back/Continue/Create present at each step. |
| Wizard step 5 Review & Create creates exactly ONE sandbox with name + description | PASS | `11-wizard-step5-review.png`; `14-created-sandbox-project.json` shows name/description, slug `gc174-acceptance-void-lancer`, source `parts` (`jsnes-nes` + `local-5eb801...` + `nes-pad`), `lastAction: up`. Kiri `gc-*` running count went 9 → 10, never more. |
| All-sandboxes overview with that sandbox | PASS (with manual refresh) | `12-sandboxes-overview-with-new-sandbox.png` — 2 sandboxes / 2 Running; new row `gc174-acceptance-void-lancer`, detail panel shows `gc-95559e85e179-nes`, `127.0.0.1:52707/`, game `void-lancer-v1.0.0`. |
| Cleanup: down only that sandbox, remove only its test data | PASS | `13-after-down-only-ours.png` — "Down finished for nes in gc174-acceptance-void-lancer #1"; its container absent from `kiri ps`, baseline 9 `gc-*` containers still running, isolated data dir deleted. No Kiri restart, tunnel, credentials, spend, posting, push or merge. |

## Suite results (all run in this worktree, after dependency install)

- `.venv/bin/python -m pytest tests -q --ignore=tests/url-source/test_url_source.py`: **195 passed, 11 subtests passed**.
- `npm --prefix desktop test`: **185 pass / 0 fail**; `npm --prefix desktop run check`: **OK**.
- `npm --prefix sdk test`: **18 pass / 0 fail**.
- `git diff --check`: **clean**.

## Findings (documented, not changed in this bounded run)

1. **Dark-on-dark text under system light appearance** (real UI defect). macOS is in light appearance and
   settings default `appearance.theme = 'system'`. `desktop/src/styles/tokens.css` overrides `--text` to
   `#17191d` in its `@media(prefers-color-scheme:light)` block, but `desktop/src/styles.css` owns the
   page background token `--bg: #101411` and tokens.css never overrides it. Result: headings, breadcrumb
   and project labels render dark on dark (visible in every screenshot). Owning file: `tokens.css`.
   Proposed fix: define `--bg`, `--rail`, `--panel`, `--panel-2`, `--line`, `--line-strong`, `--text-soft`
   and `--accent-ink` in every theme block so light and system-light palettes are internally consistent;
   add a static token-consistency regression test in `desktop/test/ui-ux.test.cjs`.
2. **Stale validation message** (minor). In `desktop/src/wizard-shell.js` the Validate button appends a
   new status paragraph instead of replacing the previous one, so `10-manifest-valid.png` shows both the
   old error and "Manifest is valid". Proposed fix: clear the prior status node before appending; add a
   DOM regression test. Not a false pass — the valid status is present.
3. **New sandbox is not in the managed overview until refresh** (minor). `renderer.js` runs
   `restoreFromKiri()` only once at startup, so after wizard Create the new container appears only after
   pressing **Refresh status** and then "Open the project that owns …". No container was created twice;
   this is a navigation/refresh delay, not a creation failure.

## UI/UX references

`ui-ux-pro-max-skill`, `3D-Experiences`, `threejs-skills` and `ui-skills threejs` are not installed in this
harness, and motion.dev was not consulted: this UI is a native Electron renderer with no 3D scene, canvas
or animation work in the bounded action. No pattern from those references was applied; native dialogs,
keyboard focus, ARIA stepper and reduced-motion CSS were preserved. The one applicable general pattern —
contrast/theme-token consistency — is reported as finding 1 rather than applied, because restyling the
shipped themes would exceed the evidence-only scope.

## Explicitly unverified

- Gameplay inside the emulator window was **not** watched visually; evidence is the player URL, `responding`
  health and the running container with the verified ROM.
- "Add to library", favorites, controller remap, Export/Import/Duplicate, each Settings group, Spanish
  locale and explicit light/dark themes were not driven in this bounded run (one sandbox only).
- Detail pages for console/game/controller registry kinds were not individually opened; the marketplace
  grid, search/filter and one template preview were.
- No code fix or regression test was added; findings 1–3 remain open.
