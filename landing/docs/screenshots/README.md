# Landing fix pass: verification (2026-11-29)

Full-page captures of `landing/index.html` served over HTTP (`python3 -m http.server` in
`landing/`), taken with Playwright Chromium after scrolling the whole page so lazy images
load: `landing-1440.jpg`, `landing-1024.jpg`, `landing-768.jpg`, `landing-390.jpg`.
`http-check.json` holds the raw check output for each width: horizontal scroll, image
loads, console errors and warnings, failed requests, and each section's height and the
gap under its content.

Results at all four widths: no horizontal scroll, 11 of 11 images load, no console errors
or warnings, no failed requests. An automated contrast pass over every visible text node
at 1440 found nothing under WCAG AA (4.5:1 body, 3:1 large). The token pairs: muted text
`#576162` on `#f5f7f0` is 5.91:1, inverse muted `#a8b4b2` on `#0b1a25` is 8.27:1.

## Defects and fixes

### Brand
| Defect | Fix |
| --- | --- |
| Header mark showed the old orange fox (`lockup-dark.svg`) | Header now shows `assets/brand/logo/kitty-head.png` (a crop of `kitty_logo.png`, copied from `desktop/assets/brand/logo/`) next to a live "Kitty" wordmark |
| Favicon was the old fox (`mark-small.svg`) | Favicon is `png/icon-32.png` and `png/icon-16.png`, with `png/icon-256.png` as the touch icon. All are the desktop app icons cut from `kitty_logo.png` |
| FAQ showed the old fox `app-icon.svg` | Removed. The FAQ no longer has an icon column |
| Stale fox files in `landing/assets/brand` | Deleted `app-icon.svg`, `app-icon.icns`, `lockup-*.svg`, `mark-*.svg`, `tray/` and the old `png/` set. `git grep` over `landing/` finds no reference to them. `.taste-skill/consistency/rendered.html`, an old snapshot that used them, was also removed. `assets/brand/README.md` and `DESIGN.md` now record the rule |

### Layout
| Defect | Fix |
| --- | --- |
| 300-400px empty gaps after Worlds, Settings and Run from source, and in Questions | The kit forced each section to at least one screen tall (`min-height: calc(var(--h) * 100vh)` on tablet and phone, a fixed `100vh` height at 1280px and up). `index.html` now lets every section size to its content at every width and keeps the kit's `--padt` / `--padb` padding. The gap under the last content is now 72px in every section at 768-1440, and 48px at 390 |
| Questions: left column empty except a stray icon | Heading on top, then the questions in two columns from 1024px up and one column below that |

### Outdated content
| Defect | Fix |
| --- | --- |
| Player section showed the old bottom bar (Play / Save / Load save) | Replaced with item 194's real-session captures from `desktop/docs/screenshots/player-overlay/`: `nes-stream-a-overlay-shown.png` (streamed NES player, VOID LANCER, full overlay including the Phone controller button) and `gb-ejs-b-overlay-hidden-running.png` (EmulatorJS Game Boy, Flooder, overlay hidden). Converted to WebP at 800 and 1600 wide |
| Player copy described the old controls | Rewritten from `templates/_shared/player-shell/shell.js` and `build.cjs`: the native window sized to a whole multiple of the picture, the overlay auto-hiding after a few seconds (4.5s in code), pause, reset, save slots, mute and volume, fullscreen, screenshot and 1×/2×/4× speed where the emulator supports them (the N64 frame player has pause and fullscreen only), the on-screen pad, the gamepad status line, and the phone controller (streamed NES player only). Keyboard list: H or F1 show/hide, P pause, Enter Start, arrows, X A, Z B, Left Shift Select, plus SNES Y/A/W/Q for X/Y/L/R |
| "Which consoles work?" said NES and SNES only | Now: the ten templates and the public registry cover NES and SNES, the wizard does N64 from URL sources, and the app catalog also lists the staging set that is not in the public registry yet (EmulatorJS NES, SNES, GB, GBC, GBA, Atari 2600, Master System, Neo Geo Pocket, WonderSwan and Virtual Boy, 40 open-licensed homebrew games, 11 controllers), each of which passed a real sandbox session (`docs/REGISTRY-EXPANSION.md`) |
| Hero proof line "Ten example templates in the repo" | Now: "One player window for every console, with keyboard, gamepad and on-screen controls. Ships homebrew only: no commercial ROMs, BIOS or firmware." |
| Limits row "Keyboard controls work in the NES player" | Now: keyboard and on-screen pad work in every player and the overlay shows gamepad status. How a gamepad maps still depends on the emulator, engine and device, and the phone controller works with the streamed NES player only. The other limits are unchanged and still true |
| App screenshots older than items 195 and 197 | All seven recaptured from this worktree with the repo's QA harness and a throwaway profile. The steps and drivers are in `desktop/docs/screenshots/landing/` and the PNGs in `desktop/docs/screenshots/landing/app/light-1280/`. Discover now shows 10 templates, 16 consoles, 43 games and 15 controllers. Settings shows the grouped nav with subtitles. Alt text was rewritten to match each new picture. Sources and SHA-256 values are in `landing/CREDITS.md`, and `share.jpg` was rebuilt from the new Studio capture |
| Create step 1 picture showed an N64 example whose Game URL pointed at a commercial-game repository | Swapped for the Registry template source view, so a commercial-game URL does not appear on a page that says it ships homebrew only. The app's built-in example has since been replaced with Tortimer (MIT homebrew) in the v0.2.0 pre-release |

### Quality
| Item | Result |
| --- | --- |
| Links | Ko-fi and GitHub Sponsors URLs are unchanged. A Releases link was added to the footer Source column. `curl` from outside: Sponsors 200. Ko-fi 403 to a script (its bot check), which is expected. The repo, README and Releases links return 404 to anonymous visitors because `EnzoVezzaro/game-composer` is **private** and has no releases yet |

## Left open
- The repo is private and has no releases, so every "Get Kitty" link 404s for the public until it is made public and a release is published.
- In the app, the overlay's **Pause** button is lime text on a lime fill and is close to unreadable (visible in `player-overlay-shown`). That is a player-shell contrast bug and needs fixing in `templates/_shared/player-shell/shell.css`.
- ~~The wizard's N64 example pointed at a commercial ROM.~~ Fixed in the v0.2.0 pre-release: it now fills Tortimer (MIT homebrew).
- `gc174-acceptance` still runs the pre-item-194 player image, so its Worlds preview shows the old player. It was not touched, as instructed.
