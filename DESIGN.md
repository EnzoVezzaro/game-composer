# Design — Kitty voxel studio (v6, shipped)

<!-- impeccable:design-schema 1 -->

Product truth, routes, IPC and Kiri rules are governed by `PRODUCT.md`, `README.md` and
`docs/UX-ARCHITECTURE.md`. This file describes the visual system that ships in `desktop/src/`
after the v6 rebuild. It replaces the graphite "studio console" system of phases 3–5 (dark
default, 0–2px radius, no pixel fonts), which the owner overruled.

## Binding references

| Reference | Role |
| --- | --- |
| `desktop/assets/brand/kitti_screen.png` | Layout and style direction for **every** view: warm light ground, thin-bordered rail, lime active pill, chunky pixel headings, rounded lime-bordered cards, voxel floating island, onboarding card. |
| `desktop/assets/brand/kitty_logo.png` | **The** logo. The tuxedo pixel cat with lime headphones is the only cat in the app. The orange cat in `kitti_screen.png` is a placeholder and is never used. |

Placeholder content in the reference ("My Awesome Game", "2 days ago", "2 Projects", the template
names and covers) is never shipped: every value comes from real state or an honest empty state.

Side-by-side evidence: `desktop/docs/screenshots/redesign/v6-compare/studio-home-vs-reference.png`.

## Brand

- All cat imagery is cut from `kitty_logo.png` by `desktop/scripts/build-brand-assets.cjs`
  (ImageMagick): flat logo ground removed by corner flood fill, original colours kept.
  - `assets/brand/logo/kitty-cat.png` — cat on its console with gamepad and blocks: rail mark.
  - `assets/brand/logo/kitty-head.png` — head with headphones: kept in the brand set, not shown in the app (the top-bar mark was removed on 2026-11-28).
  - `assets/brand/logo/kitty-peek.png` — head and paws: onboarding card, Worlds empty state.
  - `assets/brand/logo/kitty-lockup.png` — full lockup (cat, KITTY, THE GAME COMPOSER): Settings › About.
  - `assets/brand/png/icon-*.png`, `app-icon.icns` — logo cat-on-console art on a rounded
    `#100b18` tile (macOS grid) for 64px and up; 16/32/48px use a pixel-grid head of the same cat.
    Built by `desktop/scripts/build-app-icon.py` (logo-design skill); see `docs/internal/DESKTOP-ICON.md`.
- The vector marks (`mark-*.svg`, `lockup-*.svg`, `app-icon.svg`) are pixel redraws kept only for
  SVG-only contexts; no view references them. Tray icons stay monochrome template silhouettes
  because macOS requires template images.

## Colour

Light is the primary grade (`:root`); dark is derived from the same roles
(`[data-theme=dark]`, and `[data-theme=system]` under `prefers-color-scheme: dark`). Every grade
defines the whole set in `desktop/src/styles/tokens.css`. The three owner reference screens set
the direction: cream ground, white rounded cards, one bright lime action colour (sampled from the
logo's `#b7e92a`, tuned to `#c7f144`), and navy ink. Lime is the only filled action colour.

| Role | Light | Dark | Use |
| --- | --- | --- | --- |
| `--ground` | `#f7f5ea` | `#12151b` | window and workspace |
| `--rail` | `#fbfaf3` | `#171a21` | rail, table heads |
| `--surface` | `#ffffff` | `#1e222b` | cards, panels |
| `--raised` | `#eeede1` | `#282d37` | chips, tabs, hover |
| `--line` | `#e1dfd1` | `#343a46` | 1px borders, hairlines |
| `--line-strong` | `#1f2430` | `#0b0d11` | primary-button border |
| `--ink` | `#1f2430` | `#f4f5ef` | text |
| `--muted` | `#616874` | `#aab0bd` | secondary text |
| `--lime` | `#c7f144` | `#c7f144` | primary button, active rail pill, current stage, total count |
| `--lime-line` | `#a9d636` | `#9ac536` | quick-start / tour / selected card borders |
| `--lime-soft` | `#f1f9d8` | `#293318` | selected row, running pill, drop zone |
| `--focus` | `#3f5600` | `#c7f144` | 2px focus ring |
| `--ok` / `--info` / `--warn` / `--danger` | `#2f6b12` / `#175f75` / `#855400` / `#b3261e` | `#a8e06a` / `#7fd1ea` / `#f4c867` / `#ff8a80` | running / starting / warning / error |
| `--terminal-bg` / `--terminal-ink` | `#1f2430` / `#f1f4ec` | `#0f1218` / `#f1f4ec` | manifests, logs, commands (dark in both grades) |

Measured WCAG ratios (v6): light ink/ground 15.70, muted/ground 6.26, muted/raised 5.71,
on-lime/lime 12.43, focus/ground 7.49, ok/surface 6.27, info/surface 6.92, danger/danger-soft 5.58,
warn/raised 5.32, terminal 14.70. Dark ink/ground 16.04, muted/ground 7.89, muted/raised 6.25,
on-lime/lime 12.43, focus/ground 12.98, ok 10.50, info 9.48, danger 6.54, warn 9.08. State is also
carried by label and a square dot, never by colour alone.

## Type

All faces are local `.woff2` under `desktop/src/assets/fonts/` with OFL texts and
`LICENSES.md`; no remote font request.

| Token | Face | Use |
| --- | --- | --- |
| `--display` | Pixelify Sans 700 (500) | page titles ("Studio home"), card/tour headings, empty-state titles |
| `--caps` | Silkscreen 700/400 | rail group labels, section labels with hairline ("QUICK START"), table heads, stepper numbers |
| `--mono` | JetBrains Mono 400/500 | ledes and intro copy, paths, ids, ports, logs, manifests |
| `--ui` | Source Sans 3 400/500/600 | card text, buttons, form labels, body |

Page title 44–66px (Studio) / 40–58px (other views); section label 17px caps with a 1px hairline
filling the row; card title 16–18px; body 15px; mono meta 12–13px. Owner feedback 2026-11-28: the
pixel faces stay — the reference screens guide layout, cards and colour, not the typeface.

## Layout and components

- **Shell**: 212px rail (196px ≤1180px; bottom bar ≤700px) + 56px top bar + scrolling workspace,
  content max 1180px.
- **Rail**: logo cat on top; small caps groups STUDIO (Studio, Worlds + live count badge), FIND
  (Discover, Library) and SETTINGS (pinned at the bottom). Active item = lime pill with navy text;
  no edge bar. Arrow/Home/End move focus.
- **Top bar**: `Kitty / <route>` breadcrumb (no cat mark; the rail mascot is the only cat in the chrome), the open project name as a muted crumb
  (hidden when none), and two outlined pills: Kiri (last listing result: unknown / ready · N /
  unavailable) and Python (version + interpreter source; activates a re-check).
- **Buttons**: primary = lime fill, 1.5–2px dark border, 10–12px radius, icon + label; secondary =
  surface with line border; danger text; ghost for "Skip tour". Icons are local SVG masks
  (`.icon-*` in `styles.css`) that inherit `currentColor`.
- **Status chips** (Studio): rounded 12px pills with icons — Runtime (Python check), Registry
  (`registry.catalog` state: online / offline (cached) / unavailable), Projects (open count).
  Mapping lives in `desktop/src/studio-status.js`.
- **Quick-start cards**: 2px lime border, 16px radius, isometric pixel illustration (grass block,
  gamepad, bookshelf from `pixel-art.js`), title, one line, arrow; lift 2px on hover.
- **Recent projects**: thumbnail (procedural cover), name, "Opened <relative time>" from the time
  this session opened or restored it, lime "Open" pill, kebab menu (Open worlds / Edit manifest /
  Close project; Escape and outside click close it).
- **Featured templates / catalog / library cards**: procedural 64×32 pixel cover seeded by the
  entry id (`pixel-art.js#coverSvg`, data-URI SVG), kind tag top-right (Template / Game / Console /
  Controller), title, subtitle, arrow or Preview. Covers make no claim about the entry.
- **Onboarding tour** (`desktop/src/tour.js` + `shell.js`): card bottom-right on Studio home with
  the peeking logo cat, title, body, `01 / 05` counter with dots, "Skip tour" + lime "Next" (last
  step "Done"). Steps highlight the rail, Discover, Worlds and Create a sandbox. ←/→ step, Escape
  skips. Completion is stored in `localStorage` (`kitty.tour.v1`); Settings › About offers "Show
  the tour again".
- **Worlds**: stage panel (voxel state cubes on a theme-coloured ground, counts, legend); count
  chips that filter the list (lime = active filter) beside "Last read from Kiri <relative time> ·
  Refresh"; one card per project (pixel name, worst-state badge, short manifest path with the full
  path as tooltip + copy, New instance, kebab with Edit manifest / Close project…), instance groups
  (`#n · x/y running`, Start all, kebab with Stop / Remove containers), and one row per service
  (state dot, name, console · game, pill + Kiri detail, address with copy, resources · health ·
  last action with relative time). Actions follow state (`desktop/src/worlds-actions.js`): running
  → Open player, stopped/error → Start, unknown → Refresh; Logs beside it; Restart / Copy address
  and the danger items Stop… / Remove containers… in the row kebab. Stop, Remove, Restart, Close and
  the toolbar Stop all / Remove all open a confirmation (`#worlds-confirm`) that names the target and
  the consequence. While a call runs the row is `aria-busy` and offers only Cancel or a disabled
  busy label. Row grid collapses by container query (≤820px address under name, ≤620px stacked),
  so 1024 and 1280 have no horizontal scroll. The sticky detail panel repeats the row's controls,
  then "Live from Kiri" facts, "Declared in manifest", and the dark log terminal.
- **Selection**: `::selection` uses its own soft blue (`--selection`, light `#bcd9f5` on
  `#10233d`; dark `#2f5c8a` on white) so selected text never looks like a lime control.
- **Create**: three-stage stepper (current = lime, complete = lime border), two-column body
  (form | read-only manifest), actions Cancel / Back / Continue → Create.
- **Settings**: grouped nav (lime current), form rows with hairlines, About shows the logo lockup.
- **States**: skeleton cards while the registry loads; dashed empty blocks with one next step;
  error panels with title, next step, mono detail and Retry; runtime banner with copyable command.

## Voxel hero

`desktop/src/scenes/voxel-island.js` builds a deterministic floating island (grass plateau over
dirt and stone, trees, a retro computer whose screen shows the Kitty cat face, a tuxedo cat,
crates, ladders, clouds, floating sparks) as instanced Three.js cubes (`three@0.158.0`, local
`src/assets/vendor/three.min.js`). It carries no product state. One slow float and cloud drift run
only when visible, the document is visible and motion is allowed; `prefers-reduced-motion` or the
`appearance.reducedMotion` setting renders one still frame. Without WebGL the committed still
`assets/brand/pixel/island.png` (rendered from the same scene by
`scripts/render-island-still.cjs`) is shown.

## Motion

Tokens in `styles/motion.css`, published to `:root` from `motion.js` via CSSOM: feedback 120ms,
state 180ms, panel 220ms, press 90ms. Only colour, opacity and transform animate. Reduced motion
zeroes all durations and stops the island and the starting-state blink.

## Accessibility

Skip link first; route headings receive focus on navigation (no ring for programmatic focus);
visible 2px focus ring elsewhere; rail, cards, kebab menu and tour are keyboard operable; live
regions unchanged; EN/ES for all v6 copy (static markup via `data-i18n`, applied by the shell).

## Verification (v6)

`npm --prefix desktop test` 220/220, `npm --prefix desktop run check`, `npm --prefix sdk test`
18/18, Python `pytest` 215 passed (live URL-source suites under `tests/url-source`,
`tests/url-swarm` excluded as before), `git diff --check`. Screenshots:
`desktop/docs/screenshots/redesign/v6-*/` (see its README).
