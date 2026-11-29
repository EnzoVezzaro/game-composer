# Item 191 — Opus 5.5 full-page product review

Branch `ceo/opus-pages`, based on pushed `main` `1c14f9f`. Local commits only: no push, PR, merge or deploy.

The three kitti_screen references were used as **inspiration**: cream ground, white rounded cards, lime primary actions, navy ink, pixel display type, voxel art, the mascot, the STUDIO / FIND / SETTINGS rail and friendly empty states. The product keeps its own identity (the pixel faces, the transparent full-Kitty rail logo and the app icon set) and **every feature and control**.

The changes are:

- **Styles:** a new stylesheet, `desktop/src/styles/opus-pages.css`, loaded last.
- **Markup:**
  - a `data-source` tag on each Create source button;
  - the two rail sponsor anchors;
  - removal of the Settings decoration, at the owner's request.
- **Main process:** one addition, an exact-URL allowlist for the sponsor links (`desktop/src/sponsor-links.cjs`).
- **Library covers (owner request):**
  - Games show their own uploaded cover. A new read-only Python op, `library.cover`, returns it as a data URI and only reads files the library itself stored and hash-checked.
  - Consoles and controllers use a built-in hardware art catalog (`desktop/src/hardware-art.js`).

## Per-page before → after

The before frames (`before/light-1280`, `before/dark-1280`) were captured from `1c14f9f` with the same harness. The after frames are in `after/*`.

| Page | Before (divergence from references) | After |
| --- | --- | --- |
| Rail (every page) | About 90px of empty space sat between the logo and STUDIO. The transparent logo file has 21% empty canvas above the art and 25% below it | Negative margins pull the group labels up under the mark. The logo file, its 184×184 size and its `alt` are unchanged. A new **SUPPORT** group with Ko-fi and GitHub Sponsors sits directly above SETTINGS |
| Studio home | Already close to the reference | Only the rail changed. The hero, chips, quick start, recent projects and templates are all intact |
| Worlds | The live voxel stage rendered as a muddy olive slab (Lambert shading on the `--lime-soft` ground) | In light themes the stage canvas gets a brightness lift, so it reads as the reference's bright lime. Dark is unchanged. Up all, Stop all, Down all, New instance, Open player, Logs, the Phone controller menu item and Edit manifest are all intact |
| Discover grid / detail / filters | Close to the reference | The detail card gets the standard card shadow. Frame `15b` shows the Consoles kind filter working |
| Discover empty | A small dashed line in the mono font | A centred white card with the kitty mascot, a lime dashed border and the same text |
| Library (consoles / games / controllers) | **Bug:** the global Worlds `.card-actions { grid-column: 2 }` rule leaked into Library cards. Each card split into a tiny thumbnail column next to stacked Edit/Remove buttons, and titles wrapped badly | Cards stack like the reference: full-width cover, title, meta, then an Edit / Remove row pinned to the bottom, with a hover lift. The favourite heart stays on the cover. **Covers:** each game shows its own uploaded cover, and falls back to the pixel scene when it has none. Consoles show a drawing of their platform (NES, SNES, N64, or a generic box) and controllers show their pad type (NES pad, SNES pad, N64 pad, keyboard) |
| Create wizard – Select | Text-only source tiles in 3 columns left the URL sources tile alone on its own row | A 2×2 picker. Each source has a voxel glyph (grass block, bookshelf, gamepad, crate) and the selected source shows a green check, like the reference template picker. The URL/N64 fields (`08b`) and the library source (`08c`) are intact |
| Create – Configure / Review | Matches the reference stepper | Unchanged. Cancel, Back, Continue and Create are all present |
| Manifest editor | The aside scrolled away from the editor | The aside stays sticky beside the editor. Validate and Save are intact |
| Settings (all nine sections) | The decoration cramped the control column, so detected paths were cut off. The decoration was also a hard-edged cat crop pasted over a grass block | The control column is wider. After two rounds of owner feedback ("only use the kitty", then "let's just remove this"), the decoration is **removed** entirely, markup and CSS |
| Onboarding tour | Matches the reference welcome card | Unchanged (`16a` step 1, `16-tour-step-3`) |
| Native player overlay | Already lime and rounded since item 188 | Unchanged. Re-captured visible and hidden via the toggle (`after/player`) |
| Dark theme, 1024 compact, reduced motion, Spanish | — | All re-captured. At 1024×720 the rail, including the SUPPORT group, fits without scrolling |

## No feature removed: checklist (verified in the running Electron app)

The capture harness (`capture-steps.cjs`) refuses to write a frame unless the expected heading, the active rail item and the key phrases are present.

| Feature | How it was verified |
| --- | --- |
| Rail destinations | Live DOM shows Studio, Worlds (count 2), Discover, Library and Settings, with all original ids |
| Studio controls | Live DOM checklist: `open-file`, `quick-create`, `quick-discover`, `quick-worlds`, `studio-readiness`, `template-list`, `tour`, `tour-skip`, `tour-next`, `runtime-chip` |
| Worlds actions (item 187) | A live text audit requires Up all, Stop all, Down all, New instance, Open player, Logs, Phone controller and Edit manifest. The row kebab menu was opened with **Phone controller** visible (`02b-worlds-phone-menu.png`) |
| Phone controller QR (item 186) | The menu item is reachable as above. The `virtual-controller` tests pass |
| Create → visible (item 185) | Select → Configure → Review walked in the app (frames 08, 09 and 10). `create-visible.test.cjs` passes |
| SQLite catalog + URL/N64 wizard (item 189) | The URL source opens the N64 preset fields (`08b-create-url-n64.png`). The catalog tests pass |
| Native player + hideable overlay (item 186) | Captured with `capture-player-overlay.cjs` under the real `player-window.cjs` policy. Clicking `#toggle-controls` changed `aria-expanded` from true to false, hid `#controls`, set `body[data-controls=hidden]` and showed the hint. Start, Save and Load are present |
| Settings: nine groups | appearance, language, runtime, registry, library, sandboxes, controllers, menuBar and about. Each group was navigated to and captured (`12-settings-01…09`) |
| Discover search / filters / detail | Empty search (`15`), the Consoles kind filter (`15b`), and the read-only detail with Add to library and Use in new sandbox (`04`) |
| Library tabs / Add / Edit / Remove / favourite | Rendered on every card (frames 05, 06 and 07). The library tests pass |
| Tour Next / Skip | Steps 1 and 3 captured |
| Transparent full-Kitty logo + app icon set | The `rail-mark` markup is unchanged (same file, 184×184). The icon files are untouched |

## Settings round trip (owner request: change, save, retest)

Script: `settings-roundtrip.cjs`. It runs in the real app against an **isolated profile** (`GC_QA_USER_DATA`), so the owner's real settings were never touched. There are three launches:

1. **change:** every safe control in all nine groups is changed through the UI, and each change must be saved before the next one starts. **19 changes** were made, across theme, accent, density, reduced motion, language, the Python override, CPUs, memory, the port range, the pinned registry version, cache size, offline, restart policy, confirm before removing, keep data, two controller defaults and the menu bar. The theme, reduced motion, density and Spanish were all applied live.
2. **verify:** after a fresh launch, **19 of 19 persisted**. Each form shows the saved value with the "Tu ajuste" tag, the app came back in Spanish, and the Python chip reads "Settings override". Then "Reset this section" was pressed in each group.
3. **reset:** after a fresh launch, defaults are back (theme `system`, English, comfortable density, no reduced motion).

Deliberately left alone: `library.dataFolder`, `registry.url`, `runtime.kiriPath` and `runtime.socket`, because changing them would repoint real data or the Kiri daemon.

**Finding (reported, not changed):** the Controllers section has no "Reset this section" button; existing code hides it on purpose for `controllers` and `about`. Controller defaults therefore stay as set until the user picks again. This is existing behaviour, so it was not changed here.

Frames: `after/settings-roundtrip/change-*.png`, `relaunch-*.png` and `after-reset-appearance.png`.

## Library covers (owner request)

- **Games:** a game's own cover comes first. `library.cover` (Python, read-only) returns a data URI only if the file sits under the library store, keeps an allowed image suffix and size, and still matches the SHA-256 recorded when it was added. A moved or tampered file yields no image. Five new pytest cases cover these rules (`tests/registry/test_library_cover.py`; the registry suite is 67/67 pass).
- **Real-app check:** an isolated profile's library folder pointed into scratch. A local game was added there with a PNG cover, and the Games card showed `data:image/png;base64,…`, which is the uploaded cover. The real library was not touched.
- **Consoles and controllers:** `hardware-art.js` is a catalog of original pixel drawings, chosen by platform and pad type. Discover's console and controller entries use the same art. Five new unit tests cover it.
- **Not done yet, waiting on an owner decision:** for games with **no** cover, an image from the web or a frame from the game. Both are listed under "Open decisions" below.

## Sponsor links (coordinator addition)

- Two real anchors with `target="_blank" rel="noreferrer noopener"`, an `aria-label` and a `title`:
  - `#rail-kofi` → `https://ko-fi.com/enzojuniorvezzaro`
  - `#rail-sponsor` → `https://github.com/sponsors/EnzoVezzaro`
- The icons are pixel-style inline SVGs (a coffee cup and a heart). No dependency was added and nothing was downloaded.
- The visible labels are localized (`rail.support`, `nav.kofi`, `nav.sponsor`). English: Support / Ko-fi / Sponsor. Spanish: Apoyo / Ko-fi / Patrocinar.
- The links sit after Library and before the Settings group. No rail item was removed or reordered.
- The main window still denies every `window.open` and every navigation. `sponsor-links.cjs` passes **only these two exact URLs** to `shell.openExternal`. Look-alike hosts, other paths, http and loopback URLs are still denied, and unit tests cover each case.
- **Real-app check:** the harness stubs `shell.openExternal` so no browser opens, then clicks both anchors in the renderer. Result: `openedExternally = ["https://ko-fi.com/enzojuniorvezzaro","https://github.com/sponsors/EnzoVezzaro"]`, and the app stayed on `index.html`.
- Both icons are visible in the rail on every after frame, for example `after/light-1280/01-studio-home.png` and `after/dark-1024/01-studio-home.png`.

## Tests and checks

- `node --test desktop/test/*.test.cjs`, run with `GAMECOMPOSER_PYTHON` set to the repo venv so the bridge tests run instead of skipping: **321 tests, 321 pass, 0 fail, 0 skipped**. That is the 303-test baseline plus 8 new `opus-pages` guards, 5 new `sponsor-links` tests and 5 new `hardware-art` tests.
- Python registry suite (`tests/registry`, run with pytest via `uv`): **67 pass**, including 5 new cover tests.
- One existing assertion changed: `design-3refs.test.cjs` now asserts that the Settings decoration is *absent*, because the owner asked for it to be removed.
- `npm --prefix desktop run check`: **clean**.

## Not changed / reported instead

- The voxel stage fix is a CSS brightness lift on the canvas. The three.js lighting code is untouched, so there is no logic change.
- The breadcrumb's project count ("3 projects") is not translated in Spanish. This is a small i18n gap that existed before this item.
- The number of sandboxes in the Kiri listing grew while this work ran (13 → 16), from activity outside this worktree. This run never created or started anything: the QA launcher blocks `up`, `stop` and `down`, and Create was never pressed.

## Open decisions (owner)

- **Cover for a game with no uploaded cover:** fetch boxart from a public source (for example the libretro thumbnail sets on GitHub, which would send game titles to GitHub and only works for known commercial titles), or grab a frame by running the game headlessly (works offline and for homebrew, but each emulator needs its own capture path: NES first).

## Frames and SHA-256

Paths are relative to `desktop/docs/screenshots/opus-pages/`. All frames are 2× device-scale captures from the real app.

| Path | SHA-256 |
| --- | --- |
| `after/dark-1024/01-studio-home.png` | `a60a9dc6b5825dc09e7b3f9546623d88f19bb6880217811afbf589f4c42efc47` |
| `after/dark-1024/02-worlds.png` | `26a1e1bee2e2821a2b6e6dd0430774afa084bc4ffd23b0c4e82480faa50d2263` |
| `after/dark-1024/02b-worlds-phone-menu.png` | `3791d3a9401d17d032ca442ecba67ea78220aae2966ce267053f779e302897e2` |
| `after/dark-1024/03-discover.png` | `c4f4582cda2aa799e843a6856bc1844e76fd5db07fa251e6f7ee08e48da8c325` |
| `after/dark-1280/01-studio-home.png` | `aa3202d350823ee5d7c7df17970b04d2a6426a984782978cf45c82133beb8ffa` |
| `after/dark-1280/02-worlds.png` | `295b8076e81b36c3d05927456419311c537be1c24352394efd5639dd062c29b1` |
| `after/dark-1280/02b-worlds-phone-menu.png` | `4312337ff091784acbe9c393b2e8ebc28f87e225e0ad63eb6a6d3f8958686911` |
| `after/dark-1280/03-discover.png` | `c34f25f86e125a92d5fe184fe9344dd9bcd4cddd1a246197377f4e8c894e666f` |
| `after/dark-1280/04-discover-detail.png` | `02870d52b64eac8b2b44d5e36c52755acc61a6a79c7254d4d5022bef1b4a4809` |
| `after/dark-1280/05-library-consoles.png` | `dd7c8bf4ec2071884c975a519a38aed6f0272a883df2a435804c43c7ba9a6550` |
| `after/dark-1280/06-library-games.png` | `0f91cdd8b83a01ebdab63b8cc259cfb6a156ca2e0463543a32a86d8a97d6f460` |
| `after/dark-1280/07-library-controllers.png` | `d7a242a6b725a08d06f6b4f28e7239cff4f29cc4b325c34fb5f2acf49af0e753` |
| `after/dark-1280/08-create-select.png` | `a72614a29dc5cfbf7e0041da1badee34c2e81fdd160e37967332a0a6a52f4130` |
| `after/dark-1280/08b-create-url-n64.png` | `ccc6ab7317ff3c2e7fa8cf7882859397582d7e035f3bfa76f8b9725a9a411665` |
| `after/dark-1280/08c-create-library-source.png` | `68e822e80b542930b825780a2d66bf84bb3023444c96a1e525c63661be48328e` |
| `after/dark-1280/09-create-configure.png` | `0c212c681bafb7579380fd397ba898cc962baae68e596126d26ff74d9d2d9491` |
| `after/dark-1280/10-create-review.png` | `bef054c6b251116734ede07e1e1b62d2f42cac6ba65fc951ff896807e6b6c225` |
| `after/dark-1280/11-manifest-editor.png` | `043ba31a0a0036fef588b834f88f8d776f4cc7476a6d854b6b74eb962873b6ea` |
| `after/dark-1280/12-settings-01-appearance.png` | `95242150fded0ee0275846e5da5b6d45c79fe0602e2d1cd30bfde951bb9c3e32` |
| `after/dark-1280/12-settings-02-language.png` | `6d3c8d7dacfd1ddb9779244452e4768f4d902a79ae6d319e0a63f6265a637e6d` |
| `after/dark-1280/12-settings-03-runtime.png` | `dbdd8b8318341243a893ebc73ad1c94adeef961d49105307d876aece49b18c5a` |
| `after/dark-1280/12-settings-04-registry.png` | `2002357373893167363dcff1d2b4635f61e5cf7d5adc7a9cb3b6a1dca7ca56db` |
| `after/dark-1280/12-settings-05-library.png` | `cd060c3c739a929fb496635b776649c6b2d8fdb460b1cde2d949424b9c3502f0` |
| `after/dark-1280/12-settings-06-sandboxes.png` | `2c44b2d3f15ebe52cd2da42d69e970bc4d4f6471b08501230921fc5dc88b9844` |
| `after/dark-1280/12-settings-07-controllers.png` | `6a038669d81d79beb7d0fff94c6e138ae931f13339648d4487c49490cb530d08` |
| `after/dark-1280/12-settings-08-menuBar.png` | `db6c8bc3e6b001960ab1fbce8625b7639a2d511d923fb631c7d3a0a1c865e082` |
| `after/dark-1280/12-settings-09-about.png` | `a9655073ebb3294334b1fb742634c1e3d7e716dc8f945c6733e1ae65f8f154aa` |
| `after/dark-1280/15-discover-empty-filter.png` | `14a2f03ce571cd248a4ca598fb28c46b7427d2e421633388971b7874ec376faf` |
| `after/dark-1280/15b-discover-filter-consoles.png` | `d5acc2f92a99aa637d0059db35bd77c7a52c29b85b185d61aacd9e0fa1b231d1` |
| `after/dark-1280/16-tour-step-3.png` | `df0ad451a7224b273f17075b17db136b3ca5d78beb9053dc8e195df40865ca07` |
| `after/dark-1280/16a-tour-step-1.png` | `08eb4f0c04c463fd0184d07d00b1f8c5c2732818919bd47e44a0b01f40aeacb6` |
| `after/dark-1280/17-studio-lower.png` | `c6ba232a4afb7ed0b6e270925e0a7477dd8ba68694f981a1fcfa887cda8fbddf` |
| `after/es-1280/01-studio-home.png` | `39f31f0e385803d1cbe136fcde20720c79b8cf4a9e062b26487487d62a3cb08a` |
| `after/es-1280/02-worlds.png` | `96093fb51c64145c96210a14dbf2a6b3f51217c9e5a3ad87de54e88e43b3eb35` |
| `after/es-1280/03-discover.png` | `a4671356657a6065fd19add1f875481fdcf950fd275df0ba88525269182d090f` |
| `after/light-1024/01-studio-home.png` | `26016242fcd7b7246db233b79e9169f5ec00f6635872450879bd55b462d6b848` |
| `after/light-1024/02-worlds.png` | `14d65421fadf936736e83f8749c570f93fc992cf1fac03dd277b11aa4d8b9743` |
| `after/light-1024/02b-worlds-phone-menu.png` | `e992be66ac67f1dbbe7ff91878f5559457af171b56e942d7ce0970bf0144ab9c` |
| `after/light-1024/03-discover.png` | `36c3f5a6b101820965a1c4b4d21bc33c99fe4e4d10463410704b4c7312e61fc6` |
| `after/light-1024/04-discover-detail.png` | `3726bb3ecc366747a452df66fd0cbf966854f001c69e0e9ed5e8860ae7b9004e` |
| `after/light-1024/05-library-consoles.png` | `7503fab799a59d5078038549f0592037bbd0b7a20983e2edd61607c6045dd904` |
| `after/light-1024/06-library-games.png` | `e73acdc3ba99d8b44a6a107c1f81130f10ba00fe963a27aaf49fb084f30a0b84` |
| `after/light-1024/07-library-controllers.png` | `4178dc4a7f6a45c9a4697c8f8fb15fdc3a2f10b71bbe1b85cfcf746059a05eda` |
| `after/light-1024/08-create-select.png` | `b3d85efd018b91acbf8b398909c0b5f2598f18bf5458eb30fee98380ab1d14b4` |
| `after/light-1024/08b-create-url-n64.png` | `fcb0f012bf58b6372c8f53a6175e4e0cabaa58389120289b70b2c5c149a5ae94` |
| `after/light-1024/08c-create-library-source.png` | `d395d6b1ed3d27fe1c87abcf6a5efe38a59292fce73be5a79f3a4131fc3c33e3` |
| `after/light-1024/09-create-configure.png` | `e9739c13357b85c4ab6c47c306c7b40e8f13a3f8d0676dbc6146af2a6ffa02de` |
| `after/light-1024/10-create-review.png` | `5136655a0750b642780d20d609b1e1bd513942a89b11b114e1d92e778106199b` |
| `after/light-1024/11-manifest-editor.png` | `a3efb9a607442c75788f553926c9237b3f381cda6f49f1f6342af36bfea1b705` |
| `after/light-1024/12-settings-01-appearance.png` | `dede3329226c269ff0b480602db1f8ca728ee4bece2ed3ce500dcb52b8346656` |
| `after/light-1024/12-settings-02-language.png` | `f9cb0f26c58742a5e2de73813ec9e3fe6b79b67a90b8eec48e465b4b8c020127` |
| `after/light-1024/12-settings-03-runtime.png` | `59477e6e43598fa00277946546387d821be013d160ba7928639491837ae60400` |
| `after/light-1024/12-settings-04-registry.png` | `872e5cb15c1ee2466958265cfa96b060547e6459181f81f1c0716fde46dcd971` |
| `after/light-1024/12-settings-05-library.png` | `3c8355c27de64123796b061718eb61bf31fb0496df9aabd6fc0890733ecb0377` |
| `after/light-1024/12-settings-06-sandboxes.png` | `a77269a9b9bb298e97effbffd04903ee34f7e8ba72036d2d94b75ffc2af5679e` |
| `after/light-1024/12-settings-07-controllers.png` | `19b05cc9dc1ab7e994a9ab8c28f0b9c56475b2098a7f8822f40830b394b554aa` |
| `after/light-1024/12-settings-08-menuBar.png` | `38bbf1a32a9b2cb058bc19079650803bdc4d75bf8000c564e7a290e940c330fb` |
| `after/light-1024/12-settings-09-about.png` | `3bde75b8bd62288d66a9ea5f1c3a664e8e5aac8a3d1b7b9f3be7f7f18aeff934` |
| `after/light-1024/15-discover-empty-filter.png` | `79ca9f746c7ae3ac41b6f9538bbba30e3bb01da1644d06a159949b3d5b1d3ece` |
| `after/light-1024/15b-discover-filter-consoles.png` | `fb356c15285e83c92cea85b7f1bdf1f189cc8e54af978d26389a2de44d0a10ae` |
| `after/light-1024/16-tour-step-3.png` | `4adc0bda86ed48fe9ca96e410d15c9addd0670c0a0d8698e65d09255105be5a2` |
| `after/light-1024/16a-tour-step-1.png` | `9ba5aae85c6cea29162d59156c97712f6ad53e5d2679144f59bd1fe4bd993ee3` |
| `after/light-1024/17-studio-lower.png` | `8156816c0c2324e89f0cf5c4a85028d02498ec3150a1e4ce9fd4cdeee67e5076` |
| `after/light-1280/01-studio-home.png` | `03954eae08c35b3b2aff3dc9b3101cb91d1b0537a8655e6ed8848817a1280fd4` |
| `after/light-1280/02-worlds.png` | `d34b5e7051ec2ea7fc6c07350ab1e2f512946a292a9cc0e2f9be35cd278e6f0a` |
| `after/light-1280/02b-worlds-phone-menu.png` | `bd08f344b1b05ff23b77ece94e54dad5ef315ed0eaf25b28b71dae6328f9ea96` |
| `after/light-1280/03-discover.png` | `da9e604bc484ebaceb1a5b05a41202c42e8c3cfdfb0da2cfd23aebbaad6029a4` |
| `after/light-1280/04-discover-detail.png` | `1b84bd1819dddb1213068e5d394c12551ffe332dcbb9b980255ddd43102570b3` |
| `after/light-1280/05-library-consoles.png` | `f29b895bd49cffe976e11ce844673943a2dad189f8dcb45f86c91503a0fe6dbe` |
| `after/light-1280/06-library-games.png` | `04daa5d564b524077e811710ed35a03da4543240597a9a04d57f64a4b6a59ad2` |
| `after/light-1280/07-library-controllers.png` | `85190d5af8d1d79202362d66298aa437111e778ccaa572e42157055487270b13` |
| `after/light-1280/08-create-select.png` | `183744f74eea55be2dda82dc80038445336b146f5eadbe5fec15171dd0b7fadf` |
| `after/light-1280/08b-create-url-n64.png` | `9fee372942632f8a385f92b1c7f39d23f28cefd075de7f46eac68f27eaa06ce8` |
| `after/light-1280/08c-create-library-source.png` | `300528911deaaa13e47dc44322ea44ad752228fad099b611d89cf35f467aab79` |
| `after/light-1280/09-create-configure.png` | `8edad27454338f55d74bbd75926e302d463047f34f60dd6ec818f2aa8271bfc1` |
| `after/light-1280/10-create-review.png` | `4d2e29436b9f7e976b4c4339b9e8aec1bf2b39f22e72a7eeec9fa1300a9b49bd` |
| `after/light-1280/11-manifest-editor.png` | `2aa8b4dbf02d791f50159995d8b5c2af35f29f9e170d788c90ea66fc08ab455d` |
| `after/light-1280/12-settings-01-appearance.png` | `4e8dcd144457fb66ee87479c5e0917ec3b2732ef7aad742aa2fb2b499c1fdc13` |
| `after/light-1280/12-settings-02-language.png` | `e8e7e854c46acc7f563d202ba1f1832679e03c240ed337b1a143b94d8de715c5` |
| `after/light-1280/12-settings-03-runtime.png` | `a6039de3359eab8bd3956a649dffb35641264b5ee712327d28cf880b97341226` |
| `after/light-1280/12-settings-04-registry.png` | `eaa2d8839c436cf648d077ad8c4753f2c39f705c2019e48249297bacb31072ea` |
| `after/light-1280/12-settings-05-library.png` | `9e17cbf85dac464ccd15f86f732a1498613246556ce03eccd0f23cc13b192731` |
| `after/light-1280/12-settings-06-sandboxes.png` | `eca93661e0bb9669a82d8e788bb74d5fa038dd51b24e1cbf80a3b7fd6fa32ce1` |
| `after/light-1280/12-settings-07-controllers.png` | `71dabc335792fa96942ce74b94390495136d4b18d7a4514c0576c009b6dd1bc9` |
| `after/light-1280/12-settings-08-menuBar.png` | `01c03c1f06dce43666d6682e45a1ce162926e1e42110fd42950b9b163f58d8e8` |
| `after/light-1280/12-settings-09-about.png` | `d4b869e92430444bf8560726e86c76cf7d9c827abf38c6703eddfd6a1b543ea3` |
| `after/light-1280/15-discover-empty-filter.png` | `f3d8b18139eeed503e7315f3a8c9a3371a9b25feceb7008246573b9456bad048` |
| `after/light-1280/15b-discover-filter-consoles.png` | `f3e46f188d57ebb0e9e6500471ea1a40392d5d26aa40ab69a4a15061e4629228` |
| `after/light-1280/16-tour-step-3.png` | `c8c6dd77003e5d6fe72b39eb17e86e60ad95b01ecd00036b005be0fc53f1982d` |
| `after/light-1280/16a-tour-step-1.png` | `2922ca62547cc6097647ad05250362b79936919e73a04d43d9baac4e4c0c83da` |
| `after/light-1280/17-studio-lower.png` | `ece5403166adcfb0fa91edca34293957682bafa066a6d24de854a5563b47d54b` |
| `after/player/player-overlay-hidden.png` | `4003f827eaec3f241884ce15ef1e2639b23bfcbe0fa6e880d7199843a0e6db61` |
| `after/player/player-overlay-visible.png` | `d405a71a3e58c9c18620c22c44e3ba09c095dc081bbe28e6bfdf323a94ec9a60` |
| `after/reduced-motion/01-studio-home.png` | `3fa0332434e5bdaa49fea4f8b09e6c29089dff24a296522d75f63ef60fa6db4c` |
| `after/reduced-motion/02-worlds.png` | `f0d46c09cf615bd9659811950f3204c5f97e61c9933a3a2dbe81760406a9795f` |
| `after/reduced-motion/02b-worlds-phone-menu.png` | `780bfb7e253a99f0924b52bffe36912c71bd0ef6ed3ed569a243d709a87b6316` |
| `after/reduced-motion/03-discover.png` | `da9e604bc484ebaceb1a5b05a41202c42e8c3cfdfb0da2cfd23aebbaad6029a4` |
| `after/settings-roundtrip/after-reset-appearance.png` | `ccffe87af90a5d44dc375fc81fbae20cb77a9e34c1517689a26f419e5c53a40b` |
| `after/settings-roundtrip/change-about.png` | `7efca7864a0b27ce0f66b9975a46c2edc6884917649330391989482908885934` |
| `after/settings-roundtrip/change-appearance.png` | `a68d16d5064e534d6d977afb42e256da30eecdf024ee94aae66516e18adc5813` |
| `after/settings-roundtrip/change-controllers.png` | `635f9493e046fe8e7164b1ae513c7851b772d7d63e590fd019e3680ca8c589ee` |
| `after/settings-roundtrip/change-language.png` | `ed78ca604cdea648d53d2e7a94f37650f649d287cc25cd618bd03835846d72b0` |
| `after/settings-roundtrip/change-library.png` | `ce31c87d009947304f58a05440e922f408d2404eca7fe43adb061c8eeb5add2b` |
| `after/settings-roundtrip/change-menuBar.png` | `6fb4f7cfabb298b203b2c2c64b237c7b18f9bd938b445aba66c86ca6a01317ce` |
| `after/settings-roundtrip/change-registry.png` | `3c52631dc765ad66066d26dd4370f2525262a8fa4b7c55f162bbf5d231a09de3` |
| `after/settings-roundtrip/change-runtime.png` | `ec0464f66498a4b7058138b9ef145399a9ca022ff3b87fd8c6a3d538fc25a0f0` |
| `after/settings-roundtrip/change-sandboxes.png` | `a5cf712996e229664baf262b6cce481e737c50dfe9bf371c7b4e967571a763e5` |
| `after/settings-roundtrip/relaunch-about.png` | `7efca7864a0b27ce0f66b9975a46c2edc6884917649330391989482908885934` |
| `after/settings-roundtrip/relaunch-appearance.png` | `a788fa48b6ddb4f0c6ad7078a332bd058177723039efc8062edf1852c0179c64` |
| `after/settings-roundtrip/relaunch-controllers.png` | `b7628e204521e04a53068a165a1a07b8c2b48a6fa5a4ee421ffd5bc700df79e6` |
| `after/settings-roundtrip/relaunch-language.png` | `7b26cfefaabb20ce0763577c4dfdb7ffda2b9e59e8a9ef5a1bb766ec62fdcecc` |
| `after/settings-roundtrip/relaunch-library.png` | `ce31c87d009947304f58a05440e922f408d2404eca7fe43adb061c8eeb5add2b` |
| `after/settings-roundtrip/relaunch-menuBar.png` | `f0288a6704930fe3693384aceb479e67e925bfec58ba88440ad24a6408bd1dff` |
| `after/settings-roundtrip/relaunch-registry.png` | `3c52631dc765ad66066d26dd4370f2525262a8fa4b7c55f162bbf5d231a09de3` |
| `after/settings-roundtrip/relaunch-runtime.png` | `ec0464f66498a4b7058138b9ef145399a9ca022ff3b87fd8c6a3d538fc25a0f0` |
| `after/settings-roundtrip/relaunch-sandboxes.png` | `3afe2c6fcb5397b644ed7c18f8a65c7436860d1585b87c1a186a6868733c4eda` |
| `before/dark-1280/01-studio-home.png` | `c6815bf8fc4026e43ed2da0c16ddd187ec92c6bf11c39100beb65a3c6ed128e2` |
| `before/dark-1280/02-worlds.png` | `a80f9f7873c6e4a76fb9b00a64ee184c6e886a75e2e4e4bd991861a3e078736d` |
| `before/dark-1280/02b-worlds-phone-menu.png` | `6a8d7db2e40aac0924fb43351e37237069598c6c0d7d0dcf70631d8b833fe9d2` |
| `before/dark-1280/03-discover.png` | `8dd52e813de905e0dee3da8375a9e7de47b34b30bd7789925d62a1b7df307f9e` |
| `before/dark-1280/04-discover-detail.png` | `07d4a80cdad8c6c3f145884f6d13ecbef4602f45ce302e43cfbb7c7422d541cf` |
| `before/dark-1280/05-library-consoles.png` | `f01647ab54eb2d2d1af7687c9208528c3009dfa31daeafa32fc63f21a7c83517` |
| `before/dark-1280/06-library-games.png` | `e8822e15c764f573cfed563fe0be809d133577eeb9d3418a516e61bf6fe0be4e` |
| `before/dark-1280/07-library-controllers.png` | `c4df9a9f5353d822cff98d7c3d202b7ebfe7f030d75259f4cec004c660e0f36a` |
| `before/dark-1280/08-create-select.png` | `ccb1a4e6046fb078519af0d98a95cd61237b710427eb574728ec691cf8fc46ef` |
| `before/dark-1280/09-create-configure.png` | `e194cfc2cb1a58dd7e5c252bd7035c0867e157f61ae63616a1035a36b59cdf39` |
| `before/dark-1280/10-create-review.png` | `88f938d1b912d056a3a24e10f928e31a500e4c56e43b5e64f62e845d651b87ae` |
| `before/dark-1280/11-manifest-editor.png` | `73a07bc24580513479bc6b5d57605ac21e0bf576f6628c69a8b20a7bc770ae2f` |
| `before/dark-1280/12-settings-language.png` | `6660e9699209fe446d0aa0649e3de5efd0bdc3a29c165c14105e3ba87d7842c1` |
| `before/dark-1280/13-settings-appearance.png` | `0a675a595737f1671ca7d158751eaa08e3a5921961d6a20bb6b994d2293dbe4f` |
| `before/dark-1280/14-settings-about.png` | `f7b0121a1020429552c3b4befc1a2be313ece7931778425417d437dea02b2f37` |
| `before/dark-1280/15-discover-empty-filter.png` | `9867d3fc4fb2b7832365f87a3bc90cb2ca76d5fe0c44ba9293dec0539c3441eb` |
| `before/dark-1280/16-tour-step-3.png` | `d5ad97fd136480e621f6729349c012b6f5a5d7994232d3c543ad355574ed790d` |
| `before/dark-1280/17-studio-lower.png` | `4f07d573e473db5152ad44fd54656537cf981678a1e6b1a5e87e035c69d7c3b4` |
| `before/light-1280/01-studio-home.png` | `70bf1a06969d1dff7481f304337fa665a2d86bffc04343b68bd55e08dd7226c4` |
| `before/light-1280/02-worlds.png` | `851567f03ad5af57c8999f48afa2df1c887ca1bb54db03bdcf13f9e0ceb9349e` |
| `before/light-1280/02b-worlds-phone-menu.png` | `13e36ff22140069f0c9e9475514afa1c78b417e6d0a3569829e28824298ec588` |
| `before/light-1280/03-discover.png` | `cd293f59c96be1d647337646537afbb02036b03dd51d8896a2b7ab141354bb92` |
| `before/light-1280/04-discover-detail.png` | `9c00a3a43a911336d871fcb48ff338753737910446618eb32b94baec04e637e7` |
| `before/light-1280/05-library-consoles.png` | `d5eac4217044b6441e79b5806b0504842858d290356a55865203e0983465d43c` |
| `before/light-1280/06-library-games.png` | `5587fcb4b4164007d429a601129f1abe16c5b3b9b6d5a729c8f20952e11d64d7` |
| `before/light-1280/07-library-controllers.png` | `b49cadaca500be0373b4a3c550d3573e31a3ec0c957c26ca1a88161072a619a1` |
| `before/light-1280/08-create-select.png` | `9bb80808a2b8bb08edacaa72a067b189e0149f973300261bd7f84ad3962629ab` |
| `before/light-1280/09-create-configure.png` | `d11cb606949bcaefd221c2d10f5db9ac99341ba4aa35f8601f78e049bc014d46` |
| `before/light-1280/10-create-review.png` | `b622e807c2217590e3a75ecee85e09006903f41d5486d48ff386f13160e3a505` |
| `before/light-1280/11-manifest-editor.png` | `5aa4a18ac65d8bee0a8c7304e6aa84df37a4a7128cf301901019ef4cbf9f72d3` |
| `before/light-1280/12-settings-language.png` | `def237edc03e509e561410f79ba4f564b045d9015b3e7c632faae05021a20e34` |
| `before/light-1280/13-settings-appearance.png` | `c028b2122ace449e192df2d969b31c1cc4faf734e176728f55f35248071d763d` |
| `before/light-1280/14-settings-about.png` | `979e82b6f832b4cb88e41f3ee18d78ef0fa6a633e04427d501e5cb8ea127c0e8` |
| `before/light-1280/15-discover-empty-filter.png` | `23b2b34e448bc96859258104b988c73a5bb420706ffa971550389aa9441384a7` |
| `before/light-1280/16-tour-step-3.png` | `80cd5bbd307b20432369c2ab618901d8412bce829e6c07fffd3809d110d4944d` |
| `before/light-1280/17-studio-lower.png` | `3479e2a583dbdc5910a00e4076c2946f41aa267fb56fb311c826f8b1470a922a` |
