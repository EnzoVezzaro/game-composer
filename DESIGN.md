# Design — Kitty studio console (2026 system)

<!-- impeccable:design-schema 1 -->

Product truth, product name, routes, Kiri rules and the existing cat brand asset are governed by
`PRODUCT.md`, `README.md` and `docs/UX-ARCHITECTURE.md`. This file replaces the first gaming-console
redesign (`7dcb0c8`, `v2`–`v4` captions) as the visual system for the desktop app. It changes no
product fact, route id, IPC channel, test or brand file. There is no landing page in this scope.

**Mode: Operate.** Creators and developers work at a desk with real Kiri state beside them. The
console language is the frame; legibility, scanability, state clarity, native focus and keyboard
behaviour outrank expression.

## Reference study and translation

Primary reference: https://dribbble.com/shots/22038835-Pixel-Art-Gaming-Website (Vineeta Sagar,
NICKELFOX). Dribbble blocks automated page reads, so the shot text was read through the public
`r.jina.ai` mirror and the published images were inspected from `cdn.dribbble.com` on 2026-11-28.
Nothing from the shot — layout, pixels, creatures, prices or copy — is copied into the product.

What was actually in the shot: a pale yellow/mint stage inside a browser frame; oversized black
display type; large rounded product cards with pastel cover bands; irregular pill category tags;
and oversized pixel-art creatures as the object of attention. Its published palette is
`#5FDBFD` sky, `#F4EBA7` pale yellow, `#F9C62C` amber, `#80EED3` mint, `#00E3B5` emerald,
`#131313` ink and `#FFFFFF`; the type board pairs a pixel face (Press Start 2P) with Airbnb Cereal.

Translated, not copied:

- **Pixel → voxel.** The reference's flat pixel creatures become *procedural voxel clusters* drawn
  by the local Three.js module from real sandbox state. No creature, mascot or illustration is
  imported; the Kitty cat mark stays exactly as shipped in `desktop/assets/brand/`.
- **Pastel stage → graphite/midnight ground.** Dark is the default because this is a tool used with
  Kiri logs and live state; the reference's yellow/mint/amber appear as restrained secondary
  signals, not as a cream SaaS page.
- **Rounded cards and pill tags → framed keys and stepped tags.** The hard-edged hardware language
  of the baseline is kept where it serves density, but the v4 composition (6px lime bezel, 112px
  key rail, 64px headings, four-cell stat strip, `kind` cover bands) is replaced, not polished.
- **Pixel type → geometric display.** A pixel font is never used for UI text or headings; the pixel
  character lives in stepped 1px details, voxel geometry and nearest-neighbour data stamps only.
  This is the guard against a "generic SaaS with a pixel font" result.
- **Marketplace energy → real catalog data.** Cards carry only the catalog's own name, kind,
  publisher, version, license, checksum state and description; no invented prices, sales or art.

## Direction contract (brief-pinned; no seed roll)

**THESIS.** A studio console for declaring and launching real Kiri sandboxes. The registry reads as
a collectible catalog, the working views as a dark instrument panel; the refused default is a
neutral dashboard with a cute font pasted on it.

**OWN-WORLD.** Midnight `#080C0E` ground, graphite `#12191D`/`#1B252B` surfaces, mint-white ink
`#EFF5EE`, acid-lime `#C2F04A` as the only filled action, restrained mint/cyan/amber for starting
and selected state, signal red for errors. One-pixel frames, 0–2px radius, stepped voxel objects,
mono data, one lime action per view. With all content removed it still reads as a hardware studio:
rail keys, terminal frames, stepped geometry, a cat mark on a graphite tile.

**STORY.** A creator finds a template, previews its manifest, and launches it in three stages; a
developer reads live instances, diffs and logs without a single simulated number. Every state
names its source: Kiri, the manifest, the local library, or the local draft.

**FIRST VIEWPORT.** A compact left rail with the unchanged cat mark and six framed destinations;
a top HUD with product name, current project and Python/Kiri readiness; a workspace headed by one
geometric display line, a short lede, and one lime primary action. Beneath, a stage holds a voxel
object built from real sandbox state, with a status strip of real counts and an immediately
readable table or catalog grid. No entrance animation hides content.

**FORM.** Brief-pinned pixel-art/voxel/AI-native studio, translated through the pixel-art gaming
reference above and the Impeccable craft floor / Operate / new-work references. "AI-native" means
machine-readable structure — stable field paths, path-qualified validation, copyable commands,
readable logs and diffs — not an invented assistant feature.

**FINISH.** Unreviewed and undocumented is unfinished; this build ends with the finish review, the
verdict, DESIGN.md, and every shipping raster carrying its provenance.

## Colour system

Every theme defines a **whole** palette; never mix tokens across grades. System-light, explicit
light and explicit dark each resolve all tokens. Contrast values are WCAG 2.1 ratios computed for
the pairs below.

### Dark (default)

| Token | Value | Use | Contrast |
| --- | --- | --- | --- |
| `--ground` | `#080C0E` | window, workspace ground | ink 17.74:1 |
| `--surface` | `#12191D` | rail, panels, table header | ink 16.04:1 |
| `--raised` | `#1B252B` | cards, detail panel | ink 14.3:1 (approx.) |
| `--line` | `#334047` | 1px frame, hairline | structure only |
| `--ink` | `#EFF5EE` | headings, body, data | 17.74:1 on ground |
| `--muted` | `#A7B6B4` | labels, meta, secondary text | 9.35:1 on ground |
| `--action` | `#C2F04A` | the one filled button, current step, focus ring, running state | 14.83:1 on ground; ink on action 13.73:1 |
| `--mint` | `#7FE7C4` | starting / staged state | 11.95:1 on surface |
| `--cyan` | `#6FD8EF` | selected data, links on dark | 10.78:1 on surface |
| `--amber` | `#F4C867` | warning, needs-attention | 11.25:1 on surface |
| `--signal` | `#FF6B62` | error, danger, failed voxel state | 7.04:1 on ground |

### Light (complementary, not cream)

| Token | Value | Use | Contrast |
| --- | --- | --- | --- |
| `--ground` | `#F4F7F0` | workspace ground | ink 16.81:1 |
| `--surface` | `#FFFFFF` | rail, panels | ink 18.19:1 |
| `--raised` | `#E8EEE7` | cards, detail panel | ink > 15:1 |
| `--line` | `#C8D3CC` | 1px frame | structure only |
| `--ink` | `#101714` | headings, body | 16.81:1 on ground |
| `--muted` | `#4B5A56` | labels and meta | 6.70:1 on ground |
| `--action` | `#C2F04A` | filled button, current step (ink label) | ink on action 13.73:1; never small text on light ground |
| `--action-text` | `#345400` | lime used as text/rule on light ground | 8.04:1 on ground |
| `--mint-text` | `#1E7259` | starting state text | 5.38:1 on ground |
| `--cyan-text` | `#175F75` | links / selected data | 6.62:1 on ground |
| `--amber-text` | `#855400` | warning text | 5.94:1 on ground |
| `--signal` | `#B3261E` | error and danger text | 6.04:1 on ground |

Rules: lime fills at most one primary control and the active stage/route marker per view; mint,
cyan and amber together stay under 5% of a screen and never replace text contrast. State is also
carried by label and shape, never by colour alone. `--mint`/`--cyan` are never used as small text on
the light grade; use the `-text` variants there.

## Type system

Locally bundled files only, under `desktop/assets/fonts/` as `.woff2` with their OFL licence text
in `desktop/assets/fonts/LICENSES.md`; `@font-face` uses `font-display: swap` and a `src` that
resolves to `'self'`. No CDN, Google Fonts request or remote `@import`, now or in phase 5. System
fallbacks exist only while the bundle is absent; they are not the design.

| Role | Face | Weights | Use |
| --- | --- | --- | --- |
| Display | Archivo (Expanded/wide optical preference) | 700/800 | one page title per view, 40–56px, tracking −0.035em, 0.95 leading |
| UI | Source Sans 3 | 400/500/600 | navigation, body, labels, buttons, table text, 16px base / 14px dense |
| Technical | JetBrains Mono | 400/500 | manifests, commands, logs, ids, ports, counts, step numbers, tabular numerals |

Scale: 12 (mono meta only), 13 (labels), 14 (dense rows), 16 (body/buttons), 20 (card title),
28 (section title), 40–56 (page title). Minimum 13px for visible text; mono 11px tokens are
reserved for status chips and compact data labels. Body measure 65–75ch; headings break balanced.
Sentence case for headings and buttons except the product's own proper nouns; no tracked
all-caps paragraphs. Numerals are tabular and never break from their unit.

## Layout and materials

- Spacing scale 4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 / 96; equal content edges (24px compact,
  32px desktop); more space above a heading than below it.
- One structural grid: a fixed 96–112px rail, a 56px top HUD, and a fluid workspace with a
  max 1200px content column. Below 900px the rail collapses to an icon rail with labelled focus;
  below 640px it becomes a bottom key bar. Structure changes, type does not shrink fluidly.
- Radius family 0–2px; 1px strong borders, 2px focus ring. No glass, neon gradients, glow, hard
  4px offset shadows or rounded-everything cards. Raised overlays may use a soft 8–16px blurred
  shadow with a 1px offset; panels sit one step off the ground.
- Voxel stage: a graphite tile with a 1px lime rule and a procedural Three.js object; it never
  covers text, logs or a control, and it is a still frame under reduced motion.
- Terminal frames (manifest, command, log tail) use the mono face on a fixed dark field in both
  themes, with a 1px frame and no glass. Light theme inverts chrome, not the terminal ink.
- The browser parts that are not drawn still belong to the system: text selection, caret,
  scrollbars, underline offset and focus ring are themed from the palette.

## Reusable component inventory

| Component | Anatomy | Required states |
| --- | --- | --- |
| App shell | rail + HUD + routed workspace + skip link | theme grade, compact/dense, hidden rail |
| Rail key | drawn SVG icon + short label + count badge | default, hover, focus-visible, current, disabled |
| Runtime HUD chip | dot + Python/Kiri state + recheck action | checking, ready, error |
| Page head | display title, lede, at most one filled action | empty, ready, busy |
| Data panel / stage | 1px frame, header, content, optional voxel canvas | default, loading (skeleton), empty, error |
| Registry card | real `kind` stamp, name, publisher/version/license, verified pill, Preview | default, hover, focus, selected, filtered-out |
| Library tile | title, console, cover, favorite, edit | default, hover, focus, favorite, empty |
| Controller panel | authored layout SVG + remap selects | default, focus, remapped, unknown layout |
| Status pill | label + shape + status colour | unknown, starting, running, stopped, error/failed |
| Instance / world row | project group, instance header, service rows, actions | default, selected, pending, cancelled, error |
| Terminal frame | mono text, scroll region, copy action | idle, streaming, empty, error |
| Form control | visible label, input, hint, inline error | default, hover, focus, disabled, invalid, valid |
| Schema form | field paths, required marks, Advanced `<details>` | collapsed, expanded, invalid, new schema field |
| Stepper | three stages, current marker, Back | current, complete, upcoming, disabled |
| Validation / error panel | title, next step, path-qualified detail, Retry/Copy | error, warning, success, dismissed |
| Empty state | one sentence on what to do next + action | first-run, filtered-out, no Kiri |
| Confirmation | inline panel for destructive actions; dialog only when focus must be trapped | open, confirmed, cancelled |
| Link / secondary button | text or framed key, never a second filled style | default, hover, focus, visited, disabled |
| Status line | `role="status"` notice with timestamp | idle, busy, success, failure |
| Settings group nav + form | nine groups, saved/reset status, restart-needed note | active, saved, invalid, reset |

Every interactive component implements default, hover, focus-visible, active/pressed, selected,
disabled, loading, error and (where meaningful) success. Loading uses a skeleton in place of real
content; no spinner replaces a label. Focus never animates and is never hidden by the HUD.

## Motion and 3D foundation (phase 4, wired in phase 5)

- Motion tokens live in `desktop/src/styles/motion.css` and are applied through the DOM-free
  `desktop/src/motion.js`: feedback 120ms, state change 180ms, panel/stage change 220ms, one
  settle curve `cubic-bezier(.2,.8,.2,1)`; press 90ms. No orchestrated page-load sequence, no
  scroll reveal, no constant pulse, no delay that hides an error. Only transform/opacity/colour
  move; width, height, margin and padding never animate.
- `prefers-reduced-motion: reduce` and the saved `appearance.reducedMotion` setting force all
  durations to 0 and keep the finished state visible. The voxel module renders one still frame.
- `desktop/src/scenes/voxel-scene.js` is injectable and isolated: Three.js is passed in, never
  imported by the renderer. It uses an orthographic camera, procedural instanced voxel geometry,
  one ambient and one directional light with bounded shadows, at most one subtle loop, hover and
  selection, visibility-aware rendering, and full disposal. `starting/running/stopped/unknown/failed`
  are the only state inputs; no CPU, RAM, uptime, progress or health number is invented.
- Three.js is a local npm dependency (`three@0.158.0`, pinned because it ships a UMD build usable
  from a sandboxed `file://` renderer). Phase 5 loads a local copy under `desktop/assets/vendor/`
  with its MIT licence; no CDN script and no remote font. CSP stays
  `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:`.

## Accessibility and verification gates

- Keep every element id, `aria-label`, route id, IPC channel and test. Skip link stays first in the
  DOM; headings step one level at a time; tab order is reading order; no `tabindex` above 0.
- Status, log tail and validation messages announce through their existing ARIA live regions;
  errors name the problem and the next action. Keyboard rail/row arrows and focus restoration stay.
- Contrast gates from the tables above: body and labels ≥ 4.5:1, large text ≥ 3:1, focus ring ≥ 3:1
  on both grounds. Every theme block owns all tokens (the old dark-on-dark defect came from a
  missing `--bg` override).
- Phase 5 exits with `desktop npm test` + `npm run check`, SDK `npm test`, Python pytest (URL-source
  excluded), `git diff --check`, plus recaptured screenshots with per-view content assertions — the
  existing v4 set has duplicate frames and is provenance only.
