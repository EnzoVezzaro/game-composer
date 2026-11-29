# Item 197 — Settings port verification

Branch `ceo/port-settings` (from `main` `6d9a43e`). All work is local; nothing
pushed, merged, deployed, restarted or posted.

## What was ported

The owner asked for two features from `preserve/wip-settings-20261128`
(`5b9e6e8` / `fc5cd97`), read with `git show` / `git diff` and left untouched:

1. **Accent colour picker that actually changes the UI accent.** The radio
   markup, four localized labels, schema validation and
   `:root[data-accent]` publication in `shell.js` were already present on
   `main`; the port was the missing CSS layer in `tokens.css`: complete
   light / explicit-dark / system-dark token overrides for `lime`, `mint`,
   `blue` and `amber` (`--lime`, `--lime-hover`, `--lime-soft`, `--lime-line`,
   `--lime-ink`, `--on-lime`, `--focus`) plus `views.css` styles and swatches
   for the four choice cards. Item 195's `--control-line`, `--muted`, `--ink`
   and status colours are deliberately **not** overridden. Choice-card
   boundaries use `--control-line`, selected/focus states use `--focus`, so the
   contrast fix survives. Dark/system overrides are placed so `system` still
   follows the OS exactly.
2. **Settings navigation with a sub-title under each group.** `views.css` now
   lays out the grouped rail (`PERSONALIZE`, `RUNTIME`, `DATA`, `APP`), the
   icon tile, the group name and its `settings.navDesc.*` line, alongside the
   workspace header, section intro and card/choice layout the ported markup
   needs. All copy comes from the existing `en`/`es` keys; no new strings were
   needed and no hard-coded copy was added.

A real defect surfaced during verification: `shell.js` attached navigation
handlers to every `[data-group]`, including the content `<section>`. A click
on any preference re-navigated, made the form's paint epoch stale and left the
checked accent card behind the saved value. The handler is now scoped to
`.settings-groups [data-group]`; this is the only `shell.js` change.

Item 195's contrast tokens/focus ring and item 196's Controllers rethink plus
GitHub repo links are unchanged in behaviour and were re-verified in the app.

## Real-app verification

* `npm --prefix desktop start` launched the real Electron app from this
  worktree (`electron .`, PID exited cleanly after the smoke launch).
* Scripted run: `GC_QA_USER_DATA=<throwaway> npx electron
  docs/screenshots/port-settings/capture-driver.cjs`. Same app and renderer
  (`scripts/qa-launch.cjs`, `up/stop/down` blocked), throwaway profile so the
  owner's `settings.json` is never touched. Driver and steps are in this
  folder; `capture-report.json` holds all measurements.
* Each accent was selected with a **real click on its radio**. After every
  click the script read the persisted setting, `data-accent`, the resolved
  `--lime`/`--focus`/`--lime-soft` and the selected card's border, then wrote a
  screenshot. Light values: lime `#c7f144`, mint `#76dfb9`, blue `#8cc8f5`,
  amber `#f2c66f`; dark: lime `#c7f144`, mint `#76dfb9`, blue `#75bff2`,
  amber `#edc36b`. Every selected card followed the saved value.
* Nine nav sub-titles were measured as visible in light, dark, ES light and ES
  dark (e.g. `Theme, color and motion` / `Tema, color y movimiento`), with the
  expected `--muted` colours `#616874` (light) and `#aab0bd` (dark).
* Controllers rendered 11 platform rows, the Test input panel, the Open
  Library button and phone note in both themes. About rendered three
  allowlisted GitHub anchors (`repo`, `issues`, `releases`) with `target="_blank"`.
* Two benign main-process errors appeared for `project:restore` paths owned by
  another worktree; no project files there were touched.

## Screenshots (SHA-256)

| File | SHA-256 |
| --- | --- |
| `settings-light-appearance-lime.png` | `6d5c1059a208b0c7f6cccb8e57da81611444b7045c3a4cc26353240cd48a4df9` |
| `settings-light-appearance-mint.png` | `48e8e28e724aeea8acf912a9760606d262ba781bb10a66fc679028b0eafa37ce` |
| `settings-light-appearance-blue.png` | `5804afc120529d2243043fc2b3584d404e80fde1063f051394855352d5febdf9` |
| `settings-light-appearance-amber.png` | `d6036614df7f5c50f4d79893432af8365c5302a0d73ef156063b91efc117bf0f` |
| `settings-dark-appearance-lime.png` | `bbfeef2c01501160ba6f4fe60cc356d0fdcafd058af993a15656f811391c3463` |
| `settings-dark-appearance-amber.png` | `f877eda915e298ea1d6a918acf0423c8bc619f5367d6f10275e98d0ad0b700db` |
| `settings-light-controllers.png` | `75621f853a5c3f54c76dff087eeebf0950e3441cc5b48de17986557d355b1483` |
| `settings-dark-controllers.png` | `97c1fac74098ee6a773135a933c8bf10ba462797373bba386c9358e5bbabdfe6` |
| `settings-light-about-repo-links.png` | `a9144ff2da6a30487022d5c3e4a2ba7db89fa821b8e4b06e1ed29dd4932c974b` |
| `settings-light-about-repo-links-lower.png` | `bb0d830de069a5943861c1e59173964ce1f87d6555e76f747313b898cda56d3a` |
| `settings-es-light-appearance.png` | `748b3434dd6fb5bb729097f3daeaa21287f4e4b7825d579baf0c47008ce2137a` |
| `settings-es-dark-appearance.png` | `e094df0056b8b2074c0f15bcafc021c0f376fe2d3e56347fc02e8bca0824f27d` |
| `settings-es-light-controllers.png` | `8c0e1757d9f60ef5095e5ff3ee98914a6bd2f5c373a6f718a290b60d58d7743a` |
| `capture-report.json` | `01c5fcaf767cc05964e3a9038ba0d164d129226fd5203bcbd1a48d3c884b61bb` |

## Checks

* `node --test desktop/test/*.test.cjs`: **377 tests, 377 pass, 0 fail**.
  No assertion was weakened. Added: an accent-picker regression test (four
  translated choices, checked state follows the saved value, distinct CSS
  accent colours, schema fallback) in `views-settings.test.cjs`, and a shell
  regression test for rail-scoped nav clicks in `shell.test.cjs`. The 18
  theme/OS/accent combinations in `contrast-tokens.test.cjs` now run too.
* `npm run check --prefix desktop`: passes.
* Dependencies installed for the run (`npm --prefix desktop ci`,
  `npm --prefix sdk ci`, `uv pip install -e .`) are gitignored, not committed.

## Files changed

* `desktop/src/shell.js` — scope Settings nav clicks to the rail.
* `desktop/src/styles/tokens.css` — four accent token grades (light, dark, system-dark).
* `desktop/src/styles/views.css` — grouped nav + subtitles, cards, choice/accent picker, responsive layout.
* `desktop/test/shell.test.cjs` — nav-click regression test.
* `desktop/test/views-settings.test.cjs` — accent-picker regression test.
* `desktop/docs/screenshots/port-settings/` — `capture-driver.cjs`,
  `capture-port-steps.cjs`, `capture-report.json`, 13 PNGs and this report.

No conflict required dropping main's newer work.
