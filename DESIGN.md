# Design — Kitty desktop app redesign

<!-- impeccable:design-schema 1 -->

Product truth, routes, terminology and the existing Kitty cat logo asset are governed by
[PRODUCT.md](PRODUCT.md). This document records the visual direction only. There is no marketing
or landing page: the system below is applied inside the existing Electron app, across all seven
destinations (Project, Sandboxes, Registry, Consoles, Games, Controllers, Settings) and the wizard
state.

## Mode

**Operate.** Both audiences — creators publishing console sandboxes and developers debugging
manifests, ports and instances — use these screens at a desk, often with real Kiri state beside
them. Scanability, real data, state clarity and native Electron expectations still outrank
expression. The owner's later instruction replaced the earlier editorial/brutalist brief with a
gaming-product brief; legibility and keyboard accessibility still bind.

## Before state (evidence)

Real-app captures under `desktop/docs/screenshots/174/` and `175/` document the structural defect
the first pass fixed: shell and view tokens shared names with different values, so headings
rendered dark-on-dark under system-light appearance while cards flipped white.

The first redesign pass is committed at `7dcb0c8`; its frames are kept under
`desktop/docs/screenshots/redesign/` as historical evidence. Several of those frames were captured
mid-transition or after a stale route click, so they are not proof of any final direction. A second
set (`v2-*`) proved the editorial/cream direction and its rail/layout fixes; it is superseded by
the owner's redirect. A `v3-*` set proved the first gaming pass, which the owner said still only
changed colours. The current proof is the `v4-*` set: the app was structurally rebuilt — lime
window bezel, square console rail with framed keys, 64px display headings with a lime rule,
catalog-derived marketplace stat strip and category chips, storefront card covers and chunky
dashboard panels — and captured with visible-heading and active-route assertions, with animations
suppressed in the capture harness only. See `desktop/docs/screenshots/redesign/README.md`.

## Superseded brief (2026-11-28, first reading)

The owner first named Bun, Convex and Analogue landing pages. They were inspected and mapped:
Bun gave heavy display type, a hot single accent, a dark install box and benchmark-style proof;
Convex gave a warm cream/espresso/ember identity, hard stripes and letterspaced eyebrows; Analogue
gave one object per screen, a grey studio stage and almost no chrome. That system was implemented
and captured (`v2-*`). It is recorded here for provenance but is **not** the final direction: the
owner then said they wanted "something more like" the six gaming shots below, especially for the
marketplace / registry. Where the two briefs conflict, the gaming brief wins.

## Final references inspected (2026-11-28, owner redirect)

Dribbble blocks automated page reads with an AWS WAF challenge. Each shot's text and palette were
read through the public `r.jina.ai` mirror and each shot's main image was downloaded from
`cdn.dribbble.com` and inspected directly. No image or copy from a reference was copied into the
app; the app still has no new brand asset and no invented product fact.

### 27677450 — Gaming SaaS Web UI Design → dark console field + acid lime

The shot describes a dark gaming platform with "bold typography, data visualization, dark themes,
vibrant accents"; its palette includes `#050802`, `#BCE234`, `#EEFBB0`, `#335403`. The image shows
a near-black surface, very large white display type, pill navigation, lime filled CTA and lime
feature cards around a 3D console object.

Adopted:
- Near-black `#050802` dark grade and pastel light grade; acid lime `#bce234` as the **only filled
  action** colour. Secondary controls are framed keys, not tonal greys.
- Display type at weight 900, −0.045em tracking, 0.92 leading, uppercase; small mono step labels.
- Real numbers (sandbox counts, ports, resources) are the proof, set large and tabular like the
  shot's analytics cards.
- Why: the owner wants this to feel like a gaming product, and this is the closest dark SaaS
  language that still carries dense developer state.

Not adopted: 3D renders, neon gradients and glassmorphism — no such asset is in scope and they
would obscure Kiri data.

### 27898498 — CTRL+C: Gaming Desktop-OS Brand Identity → terminal frames + pixel steps

The shot's own description: pixel art, glitch art, a retro computer palette and "UI elements"
built from terminal windows, copy/paste dialogs and blocky green type.

Adopted:
- A hard terminal frame for the runtime install command, manifest preview and log tail: fixed dark
  field, lime mono text, square corners, no glass.
- Eyebrow labels and wizard steps in mono, uppercase, letterspaced, like the shot's menu chrome.
- Why: the app's own manifest/command data is literally terminal text, so this reference gives it a
  native visual home without changing any string.

Not adopted: the skull mascot and glitch animation — the Kitty cat is the binding mark and motion
stays limited to hover/press.

### 22049166 — Pixel Gaming Dashboard Design → framed panels + icon rail

The shot shows a yellow outer frame, mint inner frame, square icon rail, heavy black outlines and
pixel-art icons around a central live object.

Adopted:
- Square 0px-radius panels with 1px strong borders, a left rail of square buttons, and a mint
  studio tile behind the unchanged cat mark.
- Chunky, unmistakable borders on the registry product cards instead of hairline-only rows.
- Why: it translates "gaming desktop" into plain HTML/CSS without needing pixel-art assets.

Not adopted: the game screenshot stage and chat panel — those are not product facts here.

### 27662852 — Pixel Art Gaming Website → pastel light grade + product-card covers

The shot shows a pale yellow/green field, white rounded product cards, large black type, pixel-art
covers and pill category tags. Palette includes `#F5F7FD`, `#A5CBC0`, `#F7E09D`, `#EBC35A`.

Adopted:
- The explicit light grade is the pixel-pastel `#f5f7fd` ground with `#a5cbc0` stage, not the old
  cream field. Dark ink `#010101`, muted `#41444b`.
- Registry cards get a large flat "cover" band whose text is the real catalog `kind` (`template`,
  `console`, `game`, `controller`), coloured lime / mint / ash / surface. No artwork is invented.
- Why: this is the marketplace language the owner pointed at, and it keeps the light theme legible
  at 9:1 or better.

Not adopted: Pokémon art, prices and sale labels — Kitty has no such catalog data.

### 27299177 — Undertale Inspired Pixel Art Dating App → pixel-red signal

The shot uses a black field, blocky white display type, pixel hearts and `#BC1018` red accents
with tiny white mono copy.

Adopted:
- Pixel red `#bc1018` (light grade) / `#ff5a5f` (dark grade) as the single hot signal: section-label
  square, current wizard step, drop-target drag outline, danger actions, error accents.
- Why: it gives a second identity colour with real contrast (6.08:1 light, 6.6:1 dark) without
  competing with the lime action.

Not adopted: hearts, character cards and violet scene glow — those are someone else's product.

### 27579317 — Nebula Vault → marketplace grid, search, category control

The shot shows a dark storefront with a bold promotional banner, featured product grid, category
navigation, search field and outlined "Add to Cart" buttons on cards.

Adopted:
- Registry is a grid of framed product cards with a search input and a kind filter control at the
  top; each card has one clear Preview action. The cards use the catalog's own name, kind,
  publisher, version and license fields.
- Why: this is the specific "for the marketplace / registry" instruction from the owner.
- Light grade: `#f5f7fd` / `#ebedf1`; dark grade: `#050802` / `#14180f`; a neutral slate `#abb3cc`
  for dark muted text at 9.65:1.

Not adopted: prices, discounts, cart and reviews — Kitty does not sell or rate catalog entries.

## Structural rebuild (the v4 correction)

The owner's second correction was that recolouring was not enough. These are composition changes,
not palette changes:

- **Window.** A 6px lime bezel and 2px ink frame around the whole Electron content; the topbar is a
  title bar with three hard window squares, a framed runtime HUD tile and a 72px height.
- **Rail.** 112px console rail; the unchanged cat sits on a mint studio tile inside a lime frame;
  the seven destinations are 90×62px framed keys with mono uppercase labels, a divider after
  Sandboxes and Settings pinned to the foot. Active key is a solid lime tile with ink text.
- **Typography.** 64px/900 display headings at −0.05em and 0.9 leading with a fixed 72×8px lime
  rule; mono eyebrow labels and step chips; 17px lede; 13px mono data.
- **Registry.** A real storefront: a stat strip computed from the catalog (10 templates, 2
  consoles, 2 games, 3 controllers in this capture), clickable category chips driving the same
  filter as the select, framed search/kind fields, and product cards whose cover band is the
  catalog's own `kind`. The first card spans two columns as the featured object.
- **Project.** Templates become framed cards whose cover is the real template number in a lime
  band, with platform tags as framed chips.
- **Sandboxes.** Summary counts become bordered stat tiles with a lime top rule; the table gets a
  lime header band and a hard frame; the detail panel is a framed terminal module.
- **Wizard and settings.** Steps are chunky bordered keys with the current step filled lime;
  settings groups are framed keys and the active group is a lime tile; the controller object sits
  on a lime-framed studio stage.

No route, id, aria-label, IPC message, test, data string or brand file was changed by this rebuild;
the added stat strip and chips are computed from the existing catalog and existing kind names.

## Direction contract

**THESIS.** A game-console studio for launching and inspecting real Kiri sandboxes. The registry
reads like a game marketplace; the working views read like a dark gaming SaaS console. Both use the
same hard-edged identity: near-black or pixel-pastel ground, acid lime action, pixel-red signal and
the app's real data as the object on the page.

**OWN-WORLD.** Ground `#050802` (dark) / `#f5f7fd` (light), studio stage `#191c14` / `#a5cbc0`,
surface `#14180f` / `#ebedf1`, ink `#f5f7fd` / `#010101`, lime action `#bce234`, red signal
`#bc1018` / `#ff5a5f`, 0–2px radius, 1px strong borders, mono step labels and tabular data. With
all content removed the system is still recognisable: a dark rail with a striped cat tile, framed
cards, heavy display type, lime action and red pixel signal. Each theme owns a whole palette.

**STORY.** A creator sees the registry as a searchable catalog and the wizard as a five-step path:
preview first, create only on Create. A developer sees sandboxes as live state: status, resources,
port, health and last action, in a terminal-framed workspace with no simulated values.

**FIRST VIEWPORT.** Dark rail at the left with the cat mark, identity stripe and seven square
destinations; field-coloured topbar on the same 40px edge; 52px display heading, short lede and one
lime action; a status line or large mono summary immediately under; square data panels. Only one
button in the viewport is filled.

**FORM.** Source of record is the six gaming shots above, layered by job: Gaming SaaS for
dark/lime system, CTRL+C for terminal/step labels, Pixel Gaming Dashboard for framed panels and
rail, Pixel Art Gaming Website for the light grade and product covers, Undertale for red signal,
Nebula Vault for the registry grid. The earlier Bun/Convex/Analogue layer is retained only where it
does not conflict (one object per screen, command box as proof). The dealt `offwhite-bottle-yellow`
seed is retired.

**FINISH.** Unreviewed and undocumented is unfinished; this build ends with the finish review, the
verdict, DESIGN.md, and every shipping raster carrying its provenance.

## Implementation invariants

- Keep every element id, aria-label, route, IPC contract, test, product fact and the Kitty cat
  brand asset intact. No landing page and no new brand assets.
- One token system: raw palette in `desktop/src/styles/tokens.css` is the single source; shell and
  view tokens are aliases. System-light, explicit light and explicit dark each define a whole
  palette.
- Equal content edges; 13px minimum for small labels, 11px for mono status chips/counts and
  responsive data labels, 17px lede, 16px body, 13px mono data; visible 2px focus ring;
  hover/press feedback only, no scroll-reveal animation.
- Contrast: 18.81:1 ink/dark ground, 19.49:1 ink/light ground, 13.5:1 lime/dark ground and
  13.5:1 dark ink/lime, 9.65:1 muted/dark ground, 9.11:1 muted/light ground, 6.08–6.6:1 red
  signal/ground. Lime is never used as small text on the light grade.
- Detector (`impeccable detect`) runs once at the end, on the changed targets.
