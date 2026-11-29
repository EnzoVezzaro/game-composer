# Landing pass 2: before and after

Full-page captures over HTTP (`python3 -m http.server` in `landing/`, Playwright Chromium,
viewport height 900, page scrolled through once so lazy images and the moment load).

| Width | Before | After | After, first screen |
|---|---|---|---|
| 1440 | `before/landing-1440.jpg` | `after/landing-1440.jpg` | `after/first-1440.jpg` |
| 1024 | `before/landing-1024.jpg` | `after/landing-1024.jpg` | `after/first-1024.jpg` |
| 768 | `before/landing-768.jpg` | `after/landing-768.jpg` | `after/first-768.jpg` |
| 390 | `before/landing-390.jpg` | `after/landing-390.jpg` | `after/first-390.jpg` |

After, at all four widths: no console errors, no failed requests, no broken images, no
horizontal scroll (`scrollWidth` equals the viewport). A computed-colour check over every
visible text node at 1440 and 390 (with the source-run details opened) found no text below AA.

## What changed, per problem

### Logo and brand

- **Header mark.** The 30px crop of the busy scene and the small-caps "Kitty" text are gone.
  The header now carries one navy badge with two new crops of `kitty_logo.png`:
  `kitty-face.png` (the cat head, no gamepad or cubes) at 40px and `kitty-wordmark.png`
  (the logo's own chunky KITTY lettering) at 22px. Both come from
  `desktop/scripts/build-brand-assets.cjs`.
- **Footer brand block.** The 72px tile above the Product column and the generic pixel-font
  "KITTY" are removed. The footer opens with the full lockup (cat, KITTY, THE GAME COMPOSER)
  at up to 400px wide, so the tagline reads, beside the Get Kitty heading and button. The four
  link columns sit below it in one row.
- **Brand presence.** The hero's right half is a navy stage with the full lockup. The logo now
  shows in the header, the hero and the footer.

### Layout and design

- **Hero.** Words left (7 of 12 columns), logo stage right, Studio screenshot full width below.
  Under 1024px the stage comes first at a compact size, then the words, then the screenshot.
  The "Open-source desktop app" eyebrow moved into the lead sentence.
- **FAQ.** The two-column grid became two CSS columns, so each answer sits under its own
  question; "Where do my saves go?" no longer stretches to its neighbour. "Which consoles
  work?" is split into a short "Public today" line and an "In staging" line, with the same
  facts.
- **Rhythm.** Every section uses one padding value top and bottom (64-92px by width), and
  blocks inside a section share one gap. The empty bands around the install section and
  before Questions are gone.
- **Palette.** The sage footer is replaced by the app's navy (#0b1a25). Navy is now the only
  dark: hero stage, header badge, Player band, Know the limits, code blocks and footer. Light
  sections use the cream ground and one cream-lime tint band (Create). Lime stays the action
  and accent colour.
- **Composition.** The sections no longer repeat screenshot-plus-caption: Create sits on the
  tint band with a staggered screenshot pair; Worlds puts the heading in a row over one wide
  screenshot with its three facts in columns; Player is a navy band with the keyboard and phone
  notes in a panel and the two dark game shots below; the rest alternate split and flipped
  split. All screenshots and the honest copy are kept.

### Install section (added request)

"Run it from source" became "Install the SDK from npm". Exact copy:

> **Install the SDK from npm**
> The Kitty SDK gives your own scripts and tools typed calls for manifests and sandbox
> lifecycle. It's being published as `@kitty-game-composer/sdk` and isn't on npm yet. Once it
> is, this is the whole install.
> The desktop app is separate. It needs Python 3.10 or newer, Node.js with npm, and the Kiri
> CLI on your PATH.
> `$ npm i @kitty-game-composer/sdk`
> *Prefer running the desktop app from source?* (collapsed) Run these from the repository
> root. The app finds a working Python on its own and tells you the exact install command if
> one is missing. The desktop README has the details. Then the same five commands as before.

The footer's Help link "Run from source" now reads "Install" and still points at `#start`.

## Impeccable critique and polish

Run in one context, not two sub-agents (the dispatch brief allows no helper agents).

- Detector before: 5 low-contrast hits (static, a kit link colour on #111), cramped-padding on
  sections and list rows, a radial halo and repeating stripes from the kit's background CSS.
- Design review before: brand nearly absent (one tiny mark, a 72px footer tile), hero half
  empty at 1440, one repeated screenshot-plus-caption block, stretched FAQ rows, a sage footer
  outside the app's palette, uneven section gaps, an eyebrow label over the h1.
- Fixed in polish: everything in the lists above, plus the eyebrow, `::selection` in lime on
  navy, visible focus rings on the badge, footer links and the details summary, 44px targets
  for footer links on phones. A two-axis grid pattern tried on the hero stage was flagged by
  the detector as a stock pattern and removed.
- Detector after: low-contrast is gone. The remaining hits are static-analysis false positives
  (section and list padding measured without the stylesheet) and the kit's background CSS,
  which this page does not use.
