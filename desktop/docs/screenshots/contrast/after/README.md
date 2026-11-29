# Contrast audit: after-screenshots (v0.2.0 pre-release)

These were captured by `desktop/scripts/contrast-audit/run.cjs` on 2026-11-29
from this branch. The app ran with a throwaway userData folder and with
`GC_QA_SIMULATED_STATUS=1`, so container operations were blocked and the
runtime rows were simulated.

- `light/`, `dark/`: every audited view with the default **lime** accent
  (31 views each; `manifest-editor` was skipped by the owner-sandbox guard).
- `accents/<accent>-<theme>/`: Studio, Worlds, Discover, Create › Select and
  Settings › Appearance for **mint**, **blue** and **amber**, in light and in dark.

The audit applies each theme and accent directly with `applyPreferences` and
never saves Settings. On the Settings › Appearance page, the checked radio
cards therefore show the stored preferences (System / Arcade lime), while the
colours on screen are the theme and accent named by the folder.

The header and Worlds counts come from the machine's read-only Kiri listing.

Results for all 16 theme/accent combinations: 0 axe violations and 0 failing
computed pairs. See `docs/CONTRAST-AUDIT.md`.
