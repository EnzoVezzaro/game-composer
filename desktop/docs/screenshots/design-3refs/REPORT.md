# Item 188 — design-3refs verification report

Branch `ceo/design-3refs`, based on `e50eac7`. No push / PR / merge / deploy.

## What changed

Cream ground, white rounded cards, lime action colour and navy ink are single-source tokens in `desktop/src/styles/tokens.css` for light and dark. The rail keeps all five destinations, adds a SETTINGS group label, and now shows a **larger pixel-cat-on-a-block mark** (184px in a 212px rail). Quick-start/recent/template/catalog/library cards, the create stepper and settings sub-navigation use the rounded card rhythm; the studio voxel island is brighter; settings shows brand glyphs and a kitty-on-grass decoration; the shipped player overlay uses lime + rounded controls. **The owner's feedback was honoured: the pixel display and caps faces stay exactly as before** — the references guided layout, cards and colour only. No control, view or state was removed.

## Verification (decisive)

- Real Electron app launched from this worktree; every frame asserted against its heading, active rail item and expected phrases before capture (`capture-steps.cjs`). Player overlay captured in a real Electron window with `player-window.cjs` policy, then toggled and captured again (`capture-player-overlay.cjs`).
- `node --test desktop/test/*.test.cjs`: **303 tests, 303 pass, 0 fail, 0 cancelled, 0 skipped, 0 todo** (baseline 295 pass + 8 new design-3refs visual tests; assertions were only added/adjusted to the new rail token, none weakened).
- `npm run check`: **clean** (all `src/*.cjs`, `src/*.js`, `scripts/*.cjs` parse).
- Screenshots: **53 PNG frames**, full paths + SHA-256 below and in `MANIFEST.md`.

## No feature removed — explicit checklist

| Feature | Verified how |
| --- | --- |
| Native player window | `player-window.cjs` options (`1024x960`, title `Kitty player`, loopback-only opener) asserted by existing tests; overlay screenshots captured from a real Electron window using those exact options. |
| Hideable overlay | `#toggle-controls` click moved `aria-expanded` true→false, `#controls[hidden]` true, `body[data-controls=hidden]`, hint visible; both states screenshotted; `H` key handler and Play/Save/Load stay in the DOM. |
| Phone controller QR | Worlds row overflow menu opened in the running app; `Phone controller` item visible in `02b-worlds-phone-menu.png` (light/dark and reduced-motion); `virtual-controller` tests pass. |
| Create / visible | Three wizard stages screenshotted (Select, Configure, Review) with Cancel/Back/Continue intact; `create-visible.test.cjs` pass. |
| Worlds actions | Live DOM audit required `Up all`, `Stop all`, `Down all`, `New instance`, `Open player`, `Logs`, `Phone controller`, `Edit manifest`; state-aware cards visible in `02-worlds.png` and `02b-...`. |
| Settings sections | Live DOM audit required all nine groups (appearance, language, runtime, registry, library, sandboxes, controllers, menuBar, about); `12/13/14-settings-*.png` cover Language, Appearance and About with every row and Reset still present. |
| Studio / Discover / Library / Tour / Manifest | Screenshotted in light and dark; search, filters, Preview, tabs, read-only detail, tour Next/Skip and Validate/Save controls all still present. |

## Per-view screenshots and SHA-256

Path is relative to `desktop/docs/screenshots/design-3refs/`. Images are 2x device-scale captures from the real app.

| Set | View | Path | SHA-256 |
| --- | --- | --- | --- |
| player | Native player overlay (hidden via H) | `player-overlay-hidden.png` | `4003f827eaec3f241884ce15ef1e2639b23bfcbe0fa6e880d7199843a0e6db61` |
| player | Native player overlay (visible) | `player-overlay-visible.png` | `d405a71a3e58c9c18620c22c44e3ba09c095dc081bbe28e6bfdf323a94ec9a60` |
| dark-1024 | Studio home | `dark-1024/01-studio-home.png` | `1b56392bf8a13e9038e3c93396d708ae6f4f5d70ff02156095d07f03314e02eb` |
| dark-1024 | Worlds (state-aware cards) | `dark-1024/02-worlds.png` | `4014c14f9e330e1a0079b07643a197a78f1f147f14377894bd7798cfd2a3db07` |
| dark-1024 | Worlds row menu with Phone controller | `dark-1024/02b-worlds-phone-menu.png` | `93152f3111ada7271e412cfdfe1b684d536ae4c1a55fde70fe115eb35e00db4f` |
| dark-1024 | Discover catalog | `dark-1024/03-discover.png` | `c34798cc8c49958fadf2cc66db2a4beac8f45b06b922ff8ba215797dc484befa` |
| dark-1280 | Studio home | `dark-1280/01-studio-home.png` | `67c71d052e93163baef0eead084a31111017aa1a167b454c6a67725cc86a9ec9` |
| dark-1280 | Worlds (state-aware cards) | `dark-1280/02-worlds.png` | `204c6cfdafe6cefa59221b6b61a253ca7e1f816226bb93004ba2ce1c381cf928` |
| dark-1280 | Worlds row menu with Phone controller | `dark-1280/02b-worlds-phone-menu.png` | `16fa4de9d440e27d8a01254594a82d3346d6c93964db826d14e48f95c0fc7dd1` |
| dark-1280 | Discover catalog | `dark-1280/03-discover.png` | `663d06cac35e0dd4f29f27fb23899dbc81cee9f78252b4f4f558d9a3db9481db` |
| dark-1280 | Discover read-only detail | `dark-1280/04-discover-detail.png` | `60732c951b838d1fb9c4fc1b1c6a93af003b39ccb906e4b365189c6bd6f3c977` |
| dark-1280 | Library / Consoles | `dark-1280/05-library-consoles.png` | `df7ee25fc94496c8da1cee3aa8812ccf410da2c99a86eb52a5c27a5ba43ca6c4` |
| dark-1280 | Library / Games | `dark-1280/06-library-games.png` | `6b678fa290dce34f24509d0d2a528c5dc0f38ebb3c5d04c2407a42c34a73a042` |
| dark-1280 | Library / Controllers | `dark-1280/07-library-controllers.png` | `efd8638a82a0f4abfbc8e11f6f4335902db07b8a5919841605237266e2017193` |
| dark-1280 | Create wizard / Select | `dark-1280/08-create-select.png` | `53faea54c6a008bdacbf1957ff0c3e7b5ed1400899ba650ac359514101f5907c` |
| dark-1280 | Create wizard / Configure | `dark-1280/09-create-configure.png` | `53e851e5d8ed394a7a4f137dbfe47ac809c60014825c2874874d6833114adbcd` |
| dark-1280 | Create wizard / Review | `dark-1280/10-create-review.png` | `9fe56f427e7da1217e0b24d3869fddfa97810ad798500ba85d907c96bc4a04ce` |
| dark-1280 | Manifest editor | `dark-1280/11-manifest-editor.png` | `72d10927ba5f5911ec028ea0c39be0a640738fcf83c2845d1f5e316cf0af686f` |
| dark-1280 | Settings / Language | `dark-1280/12-settings-language.png` | `b5ee20fca48c755e7d1bc0dd31b76e9ceed83dfa96169128caa6ba507c27fa45` |
| dark-1280 | Settings / Appearance | `dark-1280/13-settings-appearance.png` | `94930ca0b8abe202ebabf6b413cbb007efac8983089934aaf9479b60fc78ceec` |
| dark-1280 | Settings / About | `dark-1280/14-settings-about.png` | `edadbf5b1c7ea4da4b28478e7086bf8358d33c2eb0564d1e8256ec17065d663c` |
| dark-1280 | Discover empty filter | `dark-1280/15-discover-empty-filter.png` | `b6030d26a3988729503bc5770383ddeec85a8c6501f0f80afb123edc04820f10` |
| dark-1280 | Onboarding tour / step 3 | `dark-1280/16-tour-step-3.png` | `038045e847bae2c472e5ba5d1a0df33f86ca138d9b40f617e0556c95be036bd6` |
| dark-1280 | Studio home / lower fold | `dark-1280/17-studio-lower.png` | `ff4a0fa9369c00fe7fba8bbecb37d2c8914172944222fcbc7788bbc52ef32f22` |
| es-1280 | Studio home | `es-1280/01-studio-home.png` | `16cdc0596d00dc2f0516fd2af213efc7e0266287b656a418cf66ec7b2ad2286a` |
| es-1280 | Worlds (state-aware cards) | `es-1280/02-worlds.png` | `92327b43f3ac9e6278ce1ec9f8b564059fd882fd80c0eab5d63e94ffff684bba` |
| es-1280 | Discover catalog | `es-1280/03-discover.png` | `89be8ecf6b733a91443f1feb50d73358bec77e7a8c18221c58779603b21650da` |
| light-1024 | Studio home | `light-1024/01-studio-home.png` | `a9d515a0d868e6236c5942566f112a4681a20797d8c79c5aa13bdefca8069268` |
| light-1024 | Worlds (state-aware cards) | `light-1024/02-worlds.png` | `1bcf8a237f32079d66731c4aea53c61fddf5eb199189197cc0bb01df02bd40a1` |
| light-1024 | Worlds row menu with Phone controller | `light-1024/02b-worlds-phone-menu.png` | `bc82c0f4830c161da5bb39ba46a9d97c4481c60f6d97d40c78fbd94b95288ace` |
| light-1024 | Discover catalog | `light-1024/03-discover.png` | `85cfc987ccd4def07f40fafaa43d810fcdb2ac0219e07ca322d7ba85a95d06ba` |
| light-1280 | Studio home | `light-1280/01-studio-home.png` | `0938cd955edbc8bd0850f776a77706055df27c5fe89624e26b11eb09e51db33b` |
| light-1280 | Worlds (state-aware cards) | `light-1280/02-worlds.png` | `f1a64e2f88173e1c755af96055373fca5c4e2cc4eb1033e6e9c1761104207255` |
| light-1280 | Worlds row menu with Phone controller | `light-1280/02b-worlds-phone-menu.png` | `991abea2ee3fe917c1d2f8f6ab188c80f99dc3ffc1d48587fa60f017ea2bdf5a` |
| light-1280 | Discover catalog | `light-1280/03-discover.png` | `dac3723fe7e488b5baea1589d4dc52a1add83dd13555329b50ed90bdb0974687` |
| light-1280 | Discover read-only detail | `light-1280/04-discover-detail.png` | `a3ebed68ee256b7dd02d1919b0c9053b386ddadd16de2026008c6aa8f9320b80` |
| light-1280 | Library / Consoles | `light-1280/05-library-consoles.png` | `33455206f18518a9636f1e89f169bc0d03cc1c186f11ca528f23a2be76d8e0e7` |
| light-1280 | Library / Games | `light-1280/06-library-games.png` | `503dfd1c5c14c1c2ab73553b2bb6acf6e670a0cafc007a653b2eeca4bbec4b78` |
| light-1280 | Library / Controllers | `light-1280/07-library-controllers.png` | `97716bdb58371fa3d7f1145c664211c13418c97a60f690ca768193ab08fe7459` |
| light-1280 | Create wizard / Select | `light-1280/08-create-select.png` | `041ed4f6edf6b01f672953d213b385b0e4f5bbb08df4895ddec395878f97dc21` |
| light-1280 | Create wizard / Configure | `light-1280/09-create-configure.png` | `0401938fdcf6e0cbb9b5ed7cc6062fe93679a4eac1e7dec44d9f5483f69ff04c` |
| light-1280 | Create wizard / Review | `light-1280/10-create-review.png` | `fdfa817f1ad10ed2aa10847aa3dcbbff5f682b96f429584f44d1f0f4eb4c2425` |
| light-1280 | Manifest editor | `light-1280/11-manifest-editor.png` | `82769308cde4b7b5ef4221d100d848c8fe2bd0006223d67675d5c5534ed6c7f6` |
| light-1280 | Settings / Language | `light-1280/12-settings-language.png` | `3f2f5dd6e773d4005a6d93b9045a1a4e499ea5bb40b1c515516211098f9f2161` |
| light-1280 | Settings / Appearance | `light-1280/13-settings-appearance.png` | `a7d733a65a164c685fbee8be24d00a1d9d3db003f0c5f36552f7501f78a98ce8` |
| light-1280 | Settings / About | `light-1280/14-settings-about.png` | `8669188dece6fcf5f093bf02a006cdea57ff52adebbd9786bbe35521b6d0a906` |
| light-1280 | Discover empty filter | `light-1280/15-discover-empty-filter.png` | `789014f7148efa919153655fbf9cbbd49039166d9aff3285d3fc66c395719c04` |
| light-1280 | Onboarding tour / step 3 | `light-1280/16-tour-step-3.png` | `43dc0797cfe169a431e1c66d49048d0d53b96b3a833756215bffc04f8123d4f2` |
| light-1280 | Studio home / lower fold | `light-1280/17-studio-lower.png` | `6ee09fb807860b6ece4b70aa5cfffd71b18b6cba45d4255fe0c408fb544a9679` |
| reduced-motion | Studio home | `reduced-motion/01-studio-home.png` | `3a3c5b9345dadb43a8424fb1f85f25f1e2e702caa655a196fe64341280e9d9ba` |
| reduced-motion | Worlds (state-aware cards) | `reduced-motion/02-worlds.png` | `e568bc0311164e46c77a5f8cfaa16ab728af004809674d706e5b013d16a43a82` |
| reduced-motion | Worlds row menu with Phone controller | `reduced-motion/02b-worlds-phone-menu.png` | `6f490511be5ad52b58b63b98bae5551fb18e7b23d35a0434d2ed3729501bc307` |
| reduced-motion | Discover catalog | `reduced-motion/03-discover.png` | `7d1972b263208423adc877750c0b251d91917c9a9c26ff440fad92c4d97d15c3` |
Total: 53 PNG frames.
