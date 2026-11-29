# Kitty landing — design record

## Primary brand mark

The primary brand mark is the owner's pixel-art Kitty logo: a cat with a headset and lime
eyes over the wordmark `KITTY / THE GAME COMPOSER`.

- Source: `desktop/assets/brand/kitty_logo.png` on `main` at `3dd7b98` (1080 x 1080 PNG).
- Local copy: `landing/assets/brand/kitty_logo.png` — byte-identical to the committed
  original (SHA-256 `c41c2778df11b85e1a3bda0b9b48e1cc72c7cc0baee975ef8dfa9dd0ec4d01f2`).
  The original file was not edited.
- Crops: `desktop/scripts/build-brand-assets.cjs` cuts every landing brand image from that
  PNG; nothing is redrawn. The landing uses three of them:
  - Header: `logo/kitty-face.png` (tight cat head) and `logo/kitty-wordmark.png` (the logo's
    own KITTY lettering) inside one navy badge (`.brand-badge`, #0b1a25), 40px and 22px tall.
  - Hero and footer: `logo/kitty-lockup-alpha.webp`, the cat, KITTY and THE GAME COMPOSER
    without the logo's tile, on the navy stage (hero) and the navy footer.
- The cut-outs lose the dark plate behind the cream KITTY letters, so they only go on dark
  grounds. Never place them on cream.

The favicon and touch icon are the desktop app icons `png/icon-16.png`, `icon-32.png` and
`icon-256.png`. No orange cat, fox or other mark; see `assets/brand/README.md`.

## Palette

One palette with the app and the logo: cream ground (#f5f7f0), one cream-lime tint band
(#edf1e1, Create), navy (#0b1a25) for every dark surface (hero stage, Player band, Know the
limits, code blocks, footer, header badge), lime (#d1f760) for actions, bullets and selection.

## Section sizing

The kit sizes each section to one or two screens. This page is screenshot-led, so
`assets/page.css` overrides that: every section sizes to its content, and `--padt` and
`--padb` are one value (64-92px) top and bottom at every width.

## Composition

Hero: words left, logo stage right, Studio screenshot full width below (stage first under
1024px). Discover: split, then flipped split. Create: tint band, three steps, staggered
screenshot pair. Worlds: heading row, one wide screenshot, facts in three columns. Player:
navy band with a keyboard panel and the two player shots. Settings: flipped split. Limits:
navy rows with the moment. Install: npm command, source steps folded in a details element.
FAQ: two CSS columns so no answer is stretched. Footer: lockup, ask, four link columns.

## Page design

- Kind: software; manifest-driven game sandbox desktop app. Main action: Get Kitty.
- Deal: Silkscreen display + Host Grotesk + JetBrains Mono, nav-centre, arrow buttons; one
  dealt moment (`line-carries-colour`) on Know the limits. The footer is the page's own navy
  footer (`.site-foot`), not the kit's statement footer.
- Copy: `COPY.md`, technical-dry with proof, scoped claims and stated limits.

## Gate

The finish gate is the authority: `GATE: PASS` must hold after any change to the page.
Full consistency check runs clean at 1440 and 390 (0 FAIL).
