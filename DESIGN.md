# Design — Kitty desktop app redesign

<!-- impeccable:design-schema 1 -->

Product truth, routes, terminology and the existing Kitty cat logo asset are governed by
[PRODUCT.md](PRODUCT.md). This document records the visual direction only.

## Mode

**Operate.** Both audiences — creators publishing console sandboxes and developers debugging
manifests, ports and instances — use these screens at a desk, often with a real Kiri state beside
them. Scanability, real data, state clarity and native Electron expectations outrank expression.
The redesign is a restyling of the existing shell, not a framework migration or a content rewrite.

## Before state (evidence)

Real-app acceptance captures under `desktop/docs/screenshots/174/` (registry, search/filter,
template preview, all five wizard steps, manifest validation, sandboxes overview) and
`desktop/docs/screenshots/175/` (menu bar) were read before editing. The documented defects in
`desktop/docs/screenshots/174/README.md`:

1. **Dark-on-dark headings and labels under system light appearance.** `styles.css` owns the page
   background (`--bg: #101411`, dark) while `views.css` line 47 overrides `--text` to `#17191d`
   under `@media (prefers-color-scheme: light)` for the unthemed shell. Heading text therefore
   renders dark on the dark page. The cards, meanwhile, flip to white (`--surface-muted: #f3f4f6`),
   so the same screen mixes two incompatible worlds. The shell tokens (`--bg`, `--panel`, `--line`,
   `--text`) and the view tokens (`--surface`, `--surface-muted`, `--text`, `--accent`) were two
   systems sharing three names with different values.
2. The light-only accent was `#5158d8`, a blue-violet that violates the no-violet/lavender rule and
   gave the wizard's Continue button a different look from every other control.
3. The wizard action bar was a full-bleed white strip, breaking the content edges.
4. Registry cards used a decorative gradient art block; catalogue cards and the action buttons had
   inconsistent shapes and sizes.

No additional live before captures were made: this worktree had no Electron install, no Python
virtualenv and no GUI session when the redesign began, so the committed 174/175 captures are the
before evidence. Electron and the Python virtualenv were installed later in the run, which allowed
real-app **after** captures but could not retroactively produce new before frames. The after set is
under `desktop/docs/screenshots/redesign/` with its capture steps in the same directory.

## Deal — from Taste Skill, not by taste

Run from this worktree:

```sh
node /Users/mac/.agents/skills/design-taste-frontend/scripts/start.mjs deal --page software
node -e "for(const l of process.argv.slice(1)){const o=l.split('|');console.log(o[Math.floor(Math.random()*o.length)])}" "dark-band|surface-pairs|space" "solid|pill|tonal|arrow"
node /Users/mac/.agents/skills/design-taste-frontend/scripts/start.mjs css --page software --palette offwhite-bottle-yellow --type familjen --radius soft --history .taste-skill/history.json
```

The app is a software product (developer/creator tool), so the **software** deal binds. The
gaming deal was also dealt for context but is not applied — Kitty is not a game.

- **Palette (dealt):** `offwhite-bottle-yellow` — off-white ground `#f7f7f7`, surface `#ebebeb`,
  bottle-ink `#0d2a1c`, muted `#5f6b64`, accent yellow `#f6e016`; action colour is the bottle ink
  with off-white label, and the inverse (dark) grade is bottle-ink ground `#0d2a1c` / surface
  `#1c3629` / off-white ink `#f7f7f7` / yellow action. No violet, no gradients, no glass.
- **Type (dealt):** `familjen` — Familjen Grotesk + IBM Plex Mono, display weight 400,
  tracking −0.03em, mono for data. Offline Electron with `style-src 'self'` cannot fetch Google
  Fonts and no new font asset is in scope, so the *translation* is the platform UI face for
  running text and `IBM Plex Mono` first in the mono stack with the system mono as its fallback.
  This is the one place a pinned product constraint (offline, unchanged CSP, no new assets)
  overrides the deal's literal face; the weight, tracking and mono/text split stay dealt.
- **Rhythm (dealt):** `space` — one ground throughout; sections parted by space, not bands,
  hairline stripes or extra surfaces.
- **Buttons (dealt):** `tonal` — one button shape; the primary is the single filled action, every
  secondary is an ink-tinted ground with no border, and text links stay links.
- **Mark:** not dealt. The Kitty cat asset under `desktop/assets/brand/` is a binding identity
  commitment and stays exactly as shipped.

Deal record: `.taste-skill/history.json`. The `offwhite-bottle-yellow` green ink is compatible
with the existing green cat mark, so the first dealt palette was kept.

## Direction contract

**THESIS.** One honest surface for launching and inspecting real Kiri sandboxes. The category
default is a dark developer console with neon accents and decorative cards; this refuses both the
neon console and the white-on-chocolate card mix of the old build. Every screen reads as one
off-white document with bottle-ink type and a single yellow signal.

**OWN-WORLD.** Off-white `#f7f7f7` ground, one raised surface `#ebebeb`, bottle-ink `#0d2a1c`
text and action, muted `#5f6b64` labels, yellow `#f6e016` reserved for focus/highlights; one
8px radius family, one hairline, one tonal button family, one tabular mono for ports, paths and
counts. Dark grade is the dealt inverse. With all content removed the system is still recognisable:
flat ground, equal 32px edges, ink-on-paper rows, one filled action.

**STORY.** A creator sees the registry and wizard as a plain, step-labelled path: preview first,
create only on Create. A developer sees the sandboxes table as live state: status, resources, port,
health and last action, with no simulated values and no decorative chrome in the way.

**FIRST VIEWPORT.** Rail at the left with the cat mark and seven labelled destinations; topbar with
the same 32px edge as the content; page heading plus lede and one filled action on the right;
status line or summary immediately under; data rows on the dealt surface with equal edges. The
primary action is the only filled button in the viewport.

**FORM.** `space` rhythm, position 1 of the dealt rhythm list (dark-band / surface-pairs / space);
`tonal` buttons, position 3 of the dealt button list (solid / pill / tonal / arrow). Seed key:
`offwhite-bottle-yellow` / `familjen` / `space` / `tonal`.

**FINISH.** unreviewed and undocumented is unfinished; this build ends with the finish review, the
verdict, DESIGN.md, and every shipping raster carrying its provenance.

## Implementation invariants

- Keep every element id, aria-label, route, IPC contract, test and the Kitty cat brand asset intact.
- One token system: the raw dealt palette is the single source; shell and view tokens are aliases.
  Every theme block must define the whole palette, so system-light, explicit light and explicit dark
  are internally consistent — this is the structural fix for the documented contrast defect.
- Equal content edges; sentence-case labels at 13px minimum; body 16px, mono data 13px; visible
  2px focus ring in the action colour; hover/press only, no scroll-reveal animation.
- Detector (`impeccable detect`) runs once at the end, on the changed targets.
