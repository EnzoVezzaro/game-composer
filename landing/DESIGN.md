# Kitty landing — design record

## Primary brand mark

The primary brand mark is the owner's pixel-art Kitty logo: a cat with a headset and lime
eyes over the wordmark `KITTY / THE GAME COMPOSER`.

- Source: `desktop/assets/brand/kitty_logo.png` on `main` at `3dd7b98` (1080 x 1080 PNG).
- Local copy: `landing/assets/brand/kitty_logo.png` — byte-identical to the committed
  original (SHA-256 `c41c2778df11b85e1a3bda0b9b48e1cc72c7cc0baee975ef8dfa9dd0ec4d01f2`).
  The original file was not edited.
- Used in the footer link column at 72 x 72, with `alt="Kitty, the game composer"`. The
  hero's text column stays text-first; the logo also shows inside the real app screenshots.
- Dark treatment: the PNG already carries its own near-black tile (`#100b18`). The
  `.brand-mark` rule sets a matching background and a soft radius so the mark sits on
  the page's dark ground without a light halo. No invert, tint or substitute mark.

The header mark is `assets/brand/logo/kitty-head.png` (a crop of the same logo, from
`desktop/assets/brand/logo/`) next to the live text wordmark "Kitty". The favicon and touch
icon are the desktop app icons `png/icon-16.png`, `icon-32.png` and `icon-256.png`. The older
orange cat-and-crate SVGs (`mark-*.svg`, `lockup-*.svg`, `app-icon.svg`, tray icons) were
removed from the landing on 2026-11-29 and must not come back. See `assets/brand/README.md`.

## Section sizing

The kit sizes each section to one or two screens. This page is screenshot-led, so
`index.html` overrides that: every section sizes to its content at every width and keeps
the kit's `--padt` / `--padb` padding, which gives the same rhythm between sections.

## Page design

- Kind: software; manifest-driven game sandbox desktop app. Main action: Get Kitty.
- Deal: hero collage, green-black-bone palette, Host Grotesk + JetBrains Mono,
  nav-centre, footer-statement, close-word, surface-pairs, arrow buttons; one dealt
  moment (`line-carries-colour`) in Evidence; sage lit ground in the hero only.
- Copy: `COPY.md`, technical-dry with proof, scoped claims and stated limits.

## Gate

The finish gate is the authority: `GATE: PASS` must hold after any change to the page.
Full consistency check runs clean at 1440 and 390 (0 FAIL).
