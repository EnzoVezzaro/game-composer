# Third-party notices

Kitty's own code is MIT licensed (see [LICENSE](LICENSE)). This repository also ships some
third-party files, and the app downloads others at run time. Each one keeps its own licence.
This file lists them. A licence text sits next to every bundled file listed in the first table.

## Bundled in this repository

| Material | Where | Licence | Licence text |
| --- | --- | --- | --- |
| three.js r158 (`three.min.js`), the Studio voxel scene | `desktop/src/assets/vendor/` | MIT, © 2010-2023 three.js authors | [`THREE-LICENSE.txt`](desktop/src/assets/vendor/THREE-LICENSE.txt) |
| Pixelify Sans, Silkscreen, Source Sans 3, JetBrains Mono (`.woff2`, Latin subsets) | `desktop/src/assets/fonts/` | SIL Open Font License 1.1 | [`OFL-*.txt`](desktop/src/assets/fonts/LICENSES.md) |
| JSNES 2.1.0 (`jsnes.min.js`), NES emulator in the browser player | `examples/nes/image/`, `templates/01`–`05`, `templates/10-console-duo/`, `tests/cli/image/` | Apache-2.0, © Ben Firshman and contributors | `JSNES-LICENSE` next to each copy |
| *8-Bit Table Tennis* v1.0 (`table_tennis_v1.0.nes`), NES homebrew by Michael Billington ([source](https://github.com/mike42/8bit-table-tennis)) | `templates/02-nes-local-homebrew/assets/`, `templates/05-nes-no-network/assets/`, `examples/nes/evidence-real/` | MIT, © 2020 Michael Billington | `8BIT-TABLE-TENNIS-LICENSE` next to each copy |
| *VOID LANCER* v1.0.0 (`void-lancer-v1.0.0.nes`), NES homebrew by Riyoway ([source](https://github.com/Riyoway/void-lancer-nes), release [v1.0.0](https://github.com/Riyoway/void-lancer-nes/releases/tag/v1.0.0), SHA-256 `5eb801aca68131a3d17fa82d8901d46f6098b878d1e00cd1c47d00c001c2405a`) | `templates/02-nes-local-homebrew/assets/` | MIT, © 2026 VOID LANCER contributors | [`VOID-LANCER-LICENSE`](templates/02-nes-local-homebrew/assets/VOID-LANCER-LICENSE), [`VOID-LANCER-SOURCE.md`](templates/02-nes-local-homebrew/assets/VOID-LANCER-SOURCE.md) |
| *Kit's Rooftop Run* (`rooftop_run.sfc`), SNES homebrew built from the OpenSNES example ([source](https://github.com/k0b3n4irb/opensnes/tree/079994ea6903d7bad19f66ed674c4afef8cff277/examples/games/rooftop_run)) | `templates/07-snes-local-homebrew/assets/` | MIT, © 2025 OpenSNES contributors, © 2012-2024 Alekmaul (PVSnesLib) | [`LICENSE`](templates/07-snes-local-homebrew/assets/LICENSE), [`ATTRIBUTION.md`](templates/07-snes-local-homebrew/assets/ATTRIBUTION.md), [provenance](examples/snes/PROVENANCE.md) |
| `yaml` npm package (SDK dependency, copied into the desktop app bundle) | installed under `sdk/node_modules/yaml` | ISC, © Eemeli Aro | shipped inside the package |

These files are made by the project and fall under its MIT licence: the `green.nes` test
cartridge (`examples/nes/make_rom.py`), the ten `composer-test-cart-*.nes` files
(`tests/catalog_seed/make_assets.py`), the tiny fixtures in `tests/configs/`, and the Kitty
logo and icons in `desktop/assets/brand/` and `landing/assets/brand/`.

## Downloaded at run time, not bundled

The app fetches these from their pinned URL and checks each against its SHA-256 before use.
None of their bytes are in this repository.

| Material | Source | Licence |
| --- | --- | --- |
| EmulatorJS 4.2.3 loader and cores (`loader.js`, fceumm, nestopia, snes9x, gambatte, mGBA, Stella, SMS Plus, Mednafen, Beetle VB) | `cdn.emulatorjs.org/4.2.3/` | GPL-3.0 (EmulatorJS); each libretro core keeps its own licence |
| gopher64 1.2.4 (N64 emulator binary) | [github.com/gopher64/gopher64](https://github.com/gopher64/gopher64) release assets | GPL-3.0 |
| *Tortimer* (N64 homebrew) | [github.com/celerizer/Tortimer](https://github.com/celerizer/Tortimer) | MIT |
| JSNES 2.1.0 for URL-sourced manifests | `unpkg.com/jsnes@2.1.0` | Apache-2.0 |
| Registry consoles, games and controllers | [game-composer-registry](https://github.com/EnzoVezzaro/game-composer-registry) | listed per entry, with texts in that repo's `licenses/` folder |

## Landing site (`landing/`)

- Fonts: Host Grotesk, JetBrains Mono and Silkscreen, loaded from Google Fonts (SIL OFL 1.1).
- App screenshots are captures of Kitty itself. Sources and SHA-256 are in
  [`landing/CREDITS.md`](landing/CREDITS.md).
- `landing/assets/` holds the page runtime and demo material of the tasteskill design kit
  (v2.5.1) that the site was built with. The icons, logos and stand-in photographs that came
  with that kit carry per-file credits in these files:
  - [`landing/assets/icons/demo/icons-credits.json`](landing/assets/icons/demo/icons-credits.json) and
    [`landing/assets/ui/icons/icons-credits.json`](landing/assets/ui/icons/icons-credits.json):
    CC0-1.0 (gilbarbara/logos, Simple Icons), ISC (Lucide) and MIT (vscode-icons) icons. Brand logos are
    trademarks of their owners and are used only to identify them.
  - [`landing/assets/photos/photos.json`](landing/assets/photos/photos.json),
    [`landing/assets/layout/img/credits.json`](landing/assets/layout/img/credits.json),
    [`landing/assets/scenes/_demo/credits.json`](landing/assets/scenes/_demo/credits.json) and
    [`landing/assets/moments/_demo/credits.json`](landing/assets/moments/_demo/credits.json):
    Unsplash License, CC0, Public Domain Mark and CC BY / CC BY-SA photographs, with author
    and source per file.

## Development-only tools (not shipped)

| Tool | Used for | Licence |
| --- | --- | --- |
| axe-core 4.10.3 | contrast audit in `desktop/` dev dependencies | MPL-2.0 |
| Electron, electron-builder | desktop app runtime and packaging; Electron's own notices (Chromium, Node.js) ship inside every built app | MIT, with bundled third-party notices |
| TypeScript | SDK build | Apache-2.0 |
| Playwright | manual end-to-end drivers in `tests/` | Apache-2.0 |
| PyYAML, jsonschema | Python core dependencies, installed by pip | MIT |

## Content rule

Kitty does not bundle or link commercial ROMs, BIOS files or firmware. Every game file in
this repository is either homebrew under a licence that allows redistribution (above) or a
synthetic test cartridge made by the project. If you find a file here that does not meet
that rule, please open an issue or follow [SECURITY.md](SECURITY.md) if it is sensitive.
