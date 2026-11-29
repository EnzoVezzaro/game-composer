# Redesign captures

## Current set — `v6-*` (voxel studio, follows `kitti_screen.png`, logo = `kitty_logo.png`)

Written by the real Electron app through `desktop/scripts/capture.cjs` (real renderer, preload,
IPC, Python bridge and Kiri; `up`/`stop`/`down` blocked by `scripts/qa-launch.cjs`, so nothing is
created, started or stopped). Step module: `capture-v6-steps.cjs`. Every frame is asserted on the
visible view's `h1`, the active rail item and expected phrases before it is written; each frame is
captured twice (after a size nudge) so a stale compositor frame cannot be saved. Themes, locale and
reduced motion go through the app's own `GCStudio.applyPreferences` with an in-memory settings
copy (nothing saved). The tour card is hidden by a harness style except on Studio frames.
Data is live from this workspace on 2026-11-28: one restored project (`gc174-acceptance`, one
running NES instance), the real registry catalog (17 entries, online), Python 3.14.7 from the repo
`.venv`, Kiri listing 12 records.

| Folder | Content |
| --- | --- |
| `v6-light-1280/` (1280×832) | 01 Studio home + tour · 02 Worlds · 03 Discover · 04 Discover detail · 05–07 Library consoles/games/controllers · 08–10 Create Select/Configure/Review · 11 Manifest editor · 12 Settings appearance · 13 Settings about (logo lockup) · 14 Discover filtered-empty · 15 Tour step 3 (Discover highlighted) · 16 Studio lower (recent, templates) |
| `v6-dark-1280/` | Same 16 frames, dark grade |
| `v6-light-1024/`, `v6-dark-1024/` (1024×720) | Studio, Worlds, Discover |
| `v6-reduced-motion/` | Studio, Worlds, Discover with `appearance.reducedMotion` (island is a still frame) |
| `v6-es-1280/` | Studio, Worlds, Discover in Spanish |
| `v6-error/` | Runtime missing (`GC_QA_NO_VENV=1`): banner light + dark, Worlds without runtime |
| `v6-compare/studio-home-vs-reference.png` | `kitti_screen.png` (left) beside the shipped Studio home (right) |

Reproduce from `desktop/`:

```sh
for s in light1280 dark1280 compact reduced es; do V6_SETS=$s npx electron scripts/capture.cjs docs/screenshots/redesign docs/screenshots/redesign/capture-v6-steps.cjs; done
V6_SETS=error GC_QA_NO_VENV=1 npx electron scripts/capture.cjs docs/screenshots/redesign docs/screenshots/redesign/capture-v6-steps.cjs
```

**Final pass recapture (2026-11-28, Opus 5.5 verification).** Every `v6-*` folder above was
recaptured from this worktree after the final-pass fixes (rail logo on its own night ground in the
light grade, Worlds stage lighting / darker pads / theme-ink selection plate / non-overlapping
instance spacing, full-width Library cards, truthful Library empty title, Review label, Select
template preview, Spanish Studio/Worlds status lines, full-width Discover no-results block). Live
data at capture time: two restored projects, two running instances, 17 registry entries, Python
3.12.9 from the worktree `.venv`, Kiri listing 13 records. New folder `v6-narrow/` (step module
`capture-v6-narrow-steps.cjs`): Studio, Worlds, Discover, Library games and Settings at 900×760 and
680×820 (bottom bar); the step fails if the page or workspace scrolls horizontally.

Known differences from the reference: the cat is the `kitty_logo.png` tuxedo cat (owner
decision), not the orange placeholder; covers are procedural pixel landscapes, not illustrated
art; recent-project times are "opened in this session" (no history store exists); Studio shows
one extra real status line (`Open: <manifest path>`) and an "Active sandboxes" list when Kiri
reports running instances; v5 frames are superseded (several were duplicates).

## Previous set — `v4-*`


`capture-v4-steps.cjs` is the step module. Every frame is asserted against the visible view's
`h1` and the active rail item before capture, so a stale hidden panel cannot be mistaken for the
new route. A harness-only style suppresses the app's 180ms view transition; app CSS is unchanged.
Captured at 1440×900 on 2026-11-28.

| Frame | View / state |
| --- | --- |
| `v4-01-project.png` | Project — template cards with real numbers as covers |
| `v4-02-registry.png` | Registry — storefront stats, chips and product cards |
| `v4-03-preview.png` | Registry preview — real manifest in the terminal field |
| `v4-04-registry-again.png` | Registry return after preview |
| `v4-05-wizard-source.png` | Create-sandbox wizard, step 1 / 5 |
| `v4-06-sandboxes.png` | Sandboxes — live Kiri state, stat tiles and detail panel |
| `v4-07-settings.png` | Settings — Appearance group |
| `v4-08-consoles.png` | My Consoles |
| `v4-09-games.png` | My Games |
| `v4-10-controllers.png` | My Controllers — object on the studio stage |
| `v4-11-registry-dark.png` | Explicit dark grade, same registry |
| `v4-12-registry-light.png` | Explicit light grade, same registry |

Reproduce from `desktop/`:

```sh
npx electron scripts/capture.cjs docs/screenshots/redesign docs/screenshots/redesign/capture-v4-steps.cjs
```

## Historical sets

- `01-*` … `10-*` — first (editorial/cream) pass. Several frames are mislabelled or were captured
  mid-transition; kept only as provenance, not proof.
- `v2-*` — editorial/cream direction with content assertions and rail/layout fixes.
- `v3-*` — first gaming palette pass; same composition as v2 with new colours only. Superseded
  after the owner said the change had to be structural.
- `capture-steps.cjs`, `capture-library-steps.cjs`, `capture-v2-steps.cjs`, `capture-v3-steps.cjs`
  — step modules for those historical sets.
