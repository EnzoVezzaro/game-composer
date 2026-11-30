# Item #235 — Kitty landing mobile consistency, second pass

Worktree branch: `EnzoVezzaro/kitty-landing-mobile-consistency`
Base commit (HEAD): `979cc292cdf77277ea2e30aa76075ac364216cb7` (`979cc29`)
Working tree: on top of that commit; this item is **not committed**, **not pushed**, **not deployed**.
Only tracked change: `landing/assets/page.css` (see "Changed files").

The `consistency` audit used is `node /Users/mac/.agents/skills/design-taste-frontend/scripts/consistency.mjs`
(the `consistency.mjs` behind `landing/.taste-skill/*/report.json`). Served `landing/` at `http://127.0.0.1:5200`.
Command run before and after (full, not `--quick`, includes section-rhythm SR-1..SR-8):

  node consistency.mjs http://127.0.0.1:5200/index.html --widths 1440,390,320 \
    --profile landing/.taste-skill/chrome-consistency --out <dir>

(Phone screenshots also captured at 320x640 / 390x844 + desktop 1440x900.)

## Stored findings reviewed
- `landing/.taste-skill/mobile-consistency-run/report.json`  (1440x900 + 390x844, full rhythm; 83 FAIL / 47 WARN at baseline)
- `landing/.taste-skill/mobile-consistency-followup/report.json` (1440 + 390 + 320, `--quick`; 56 FAIL / 60 WARN; **after first pass** which already added the 320px nav/tap-target fix in `page.css`)
- Re-rendered my own full baseline (1440,390,320): **96 FAIL / 63 WARN**

The first pass already fixed 320px nav + tap target. Those changes are in `page.css`
(`@media max-width:639px` `.brand-badge` min-height 44 + `.nav__logo` sizes; `@media max-width:359px` one-line bar).
Stored `report.json` predates the *rest* of this item; its 390px `hero-screen` (SR-1) + section-rhythm (SR-1..SR-8) FAILs **still reproduce** in my fresh baseline at 390.

## Triage: actionable mobile consistency vs broader taste/editorial
"Mobile consistency" = a real responsive/layout defect at a phone width (no overflow, on-grid, no cut text, 44px taps, correctly-centred, one-screen/two-screen rhythm, hero at fold, intact nav). It is in-scope.

### Actionable mobile-consistency findings (recorded)
320 & 390 recorded mobile FAILs include:
- `fold-action` (320): hero main button ~183px below first screen. Recorded; **FIXED in follow-up task** (scoped `<=359px`; see bottom section).
- `hero-screen` / SR-1 (390): hero ends 507px below fold (also 1440; hero includes the `.hero__shot`). **still open** (intentional; see Gaps).
- Section-rhythm SR-2 `section-height`, SR-3 `section-air`, SR-4 `one-section`, SR-6 `container-edges`, `section-tile`, `section-gaps`, `row-lines`, `split-pair` (390; many also 1440). **still open** (intentional; see Gaps).
- `off-grid` (320 & 390 & 1440): `ul.facts > li` content sits ~22.5px off the margin (custom lime bullet). **still open** (intentional bullet indent; see Gaps).
- `centre-axis` (320 & 390): `ul.keys > li` recorded as centred-but-off. **FIXED** (see below).
- `nav` (WARN, 320/390): 44px menu button ends 13px inside right line while brand starts on left. **still open** (WARN; see Gaps).
- `tap-size` (390, 320 original runs): recorded under-44 targets incl. brand badge. **first pass fixed 320; my re-check shows `tap-size` PASS at 320/390.**
- `text-contrast` (320/390): `p.hero__proof` `#576162` on `#f5f7f0` = **5.91:1**, needs 7:1. **still open** (accessibility, not a pure mobile-layout bug; see Gaps).

### Fixed in this pass
- **`centre-axis` cleared.** `ul.keys > li` (Player "Keyboard" list in `section#player`) now `text-align: center`, so every item's text sits on its container's middle axis. Recorded `centre-axis` FAIL 10→0 + WARN 7→0 across 1440/390/320. `.keys kbd` already centres its glyph.

### Not actionable — broader taste / editorial / intentional (out of scope for item #235)
Recorded but **not** mobile-consistency bugs; left unchanged:
- Visuals/house style: `visual-caption`, `caption`, `no-visual`, `text-only`, `card-visual`, `card-family`, `effect-kind`, `effect-repeat`, `hero-enter`, `moment-none`, `empty-visual`, `photo-set`, `photo-repeat`, `photo-credit`, `photo-weight`, `photo-print`, `photo-upscale`, `dark-ground`, `busy-ground`, `grounds`, `visual-empty`.
- Copy/editorial: `copy-headline`, `copy-fact`, `copy-headings`, `copy-buttons`, `copy-actions`, `copy-length`, `nav-labels`, `nav-current`, `same-action`, `action-repeat`, `cta`, `stranded-action`, `orphan`, `link-styles`, `button-styles` (taste subset), `button-contrast`.
- Structure/taste not mobile bug: `top-stagger`, `stagger`, `split-pair` (design choice `.shot-pair--stagger`; SR-8 desktop rhythm conflicts intentional), `col-edge`, `right-edge`, `proximity`, `hole`, `section-*` (see intentional below), `heading-*`.
- **Intentional page design conflicts with taste-skill "one/two-screen" doctrine.** `page.css` explicitly: "The kit sizes every section to one or two screens. This page is screenshot-led, so sections size to their content instead and keep one --padt/--padb rhythm." `main > :is(section,.section){height:auto;min-height:0}` and hero `.hero__shot` below the buttons. Satisfying SR-1 `hero-screen`, SR-2 `section-height`, SR-3 `section-air`, SR-4 `one-section`, SR-6 `container-edges`, SR-7 `row-lines`, SR-8 `split-pair`, `section-tile` would require a full re-layout/restructure (different from a mobile-consistency fix) and is **not** what item #235 asked; documented as remaining mobile gaps.
- Accessibility that is not mobile-specific: `focus-visible`, `contrast`, `text-contrast`, `focus-ring`, `focus-hidden`. (`text-contrast` on `p.hero__proof` is real but not a mobile-only issue; flagged as gap.)
- `off-grid` on `ul.facts` is conventional hanging-bullet indentation (custom lime `::before` at the line, text at +1.4em); not a mobile-only defect. Flagged as gap; not restructured to avoid regressions.
- `nav` lopsided (13px inset of inner mark vs 44px tap area): a WARN; attempted shift regressed `container-edges`, so **reverted**. Documented as gap.

## Changed files
- `landing/assets/page.css` — adds, after existing first-pass 320px nav block:
  `.keys li { text-align: center; }`
  (`.keys` = `section#player` keyboard-shortcut list; clears recorded `centre-axis`.)
- First pass in same working tree (already present, uncommitted): in `@media (max-width:639px)` `.brand-badge{min-height:44px}` + `.nav__logo.brand-badge` sizes; `@media (max-width:359px)` `.nav__bar{gap:4px}` + `.nav__actions .btn{padding-inline:6px;font-size:12px}`.
- Evidence (untracked): `landing/docs/screenshots/mobile-consistency-2026-11-30/item235-before/`, `.../item235-after/` (`-full.png` + `-top.png`, `before-/after-phone320`, `before-/after-phone390`, `before-/after-desktop1440`). Full `consistency` `report.json` in `item235-checks/`.

No `system.css`/`system.js`/`index.html` changes. No new assets.

## Before / after evidence
Fresh full `consistency` (same page, same widths 1440,390,320, same settings):
- baseline (before this pass): **96 FAIL / 63 WARN**
- after this pass:            **86 FAIL / 57 WARN**
- delta: `centre-axis` FAIL 10→0, WARN 7→0; `empty-visual` WARN +1 (rhythm re-read artifact; not a regression in layout).
- recorded stored `mobile-consistency-followup` (after first pass, `--quick`): 56 FAIL / 60 WARN — its mobile FAILs are the ones triaged above.

Screenshots (comparable; full-page + first-screen):
- phone 320x640, phone 390x844, desktop 1440x900, before vs after under `item235-before/` vs `item235-after/`.

## Targeted mobile checks rerun (results)
From fresh full run; @320 & @390:
- horizontal overflow / `off-viewport` / `spill` / `collide` / `cut-text`: **PASS**
- `tap-size` (44px min): **PASS** at 320/390 (incl. first-pass brand badge; incl. `details.source-run` 44px summary; `.nav__toggle` 44px)
- `nav` margin alignment: `container-edges` PASS left; `nav` WARN lopsided (13px inner inset) remains
- `off-grid`: PASS elsewhere; FAIL only `ul.facts` bullet indent (unchanged, intentional)
- `centre-axis`: **PASS** (was FAIL on `ul.keys`)
- `fold-action`: **PASS @390 and now PASS @320** (fixed scoped `<=359px`; see bottom section)
- `hero-screen` SR-1: FAIL recorded @390 (unchanged; intentional content-sized hero + `.hero__shot`)
- section-rhythm SR-1..SR-8 @390: `section-height`, `section-air`, `one-section`, `container-edges`, `section-tile` FAIL recorded (unchanged; intentional `height:auto` page rhythm)
- `text-contrast` `p.hero__proof` 5.91:1: FAIL recorded (unchanged)
- `tap-size`, `menu-toggle`, `focus-*`, `links`, `assets`, `font-load`, `heading-order`, `img-alt`, `a11y-name`, `page-meta`, `viewport`: PASS
- no `console` errors; `data-ready=1`; no broken images (`html data-broken` unset)

(The full per-check PASS/WARN/FAIL table is in `item235-checks/baseline-report.json` and `item235-checks/after-report.json`.)

## Remaining mobile gaps (honest)
1. `hero-screen` SR-1 @390: hero ~1351px on 844 screen; `.hero__shot` + long lead push past fold. Intentional; would need re-layout.
2. Section-rhythm SR-2 `section-height`, SR-3 `section-air`, SR-4 `one-section`, SR-6 `container-edges`, `section-tile`, `section-gaps` @390: content-sized sections vs one/two-screen doctrine. Intentional (`page.css`); not a quick mobile fix.
3. (resolved in follow-up) `fold-action` @320 fixed scoped `<=359px`.
4. (resolved in follow-up) `fold-cut` @320 fixed scoped `<=359px`.
5. `off-grid` `ul.facts` @320/390/1440: +1.4em hanging-bullet indent. Conventional; not restructured.
6. `nav` lopsided (WARN): 44px `.nav__toggle` inner mark ends 13px inside right line vs brand on left. Shifting broke `container-edges`; reverted.
7. `text-contrast` `p.hero__proof` `#576162`/`#f5f7f0` 5.91:1 < 7:1 (also 4.5:1 AA passes; taste wants 7). Not changed (not mobile-only).
8. `hero-screen`/`section-*` recorded at 1440 too; intentional/out of scope. (`fold-action` only occurs at 320; now fixed.)
9. Taste/editorial FAILs unchanged (list above): `no-visual`, `text-only`, `card-family`, `cta`, `visual-caption`, `card-*`, `copy-*`, `photo-*`, `grounds`, `focus-visible`, etc. These need separate editorial/taste work, not item #235 mobile consistency.

## Repro / no push
- Not pushed. Not deployed. Local static serve only. Re-run the command above against `landing/index.html`.

---

# Follow-up task: address 320x640 `fold-action` + `fold-cut`

Scope: `@media (max-width: 359px)`. No copy changes; no feature changes; no change at >=360px (390px phone + 1440px desktop composition untouched).

## Two actionable findings — exact before / after
`consistency.mjs`, `--widths 1440,390,320`, full (not `--quick`), same page.

**`fold-action` @ 320x640**
- selector: `div.hero__grid > div.hero__text > div.btn-row > a.btn.btn--primary` ("Get Kitty on GitHub", hero main CTA)
- BEFORE (`item235-fold-checks/before-report.json`, pass-2 state): **FAIL** — hero main button `top=822.7px` on a 640px first screen (`fold-action`; `hero-screen` SR-1 also FAIL `hero-screen` intentional). Recorded msg: *"the hero's main button ... starts 183px below the first screen (640px tall): it is not seen on load"*.
- AFTER (`item235-fold-checks/after-report.json`): **PASS / not recorded**. Measured `primary` `top=553.9 bottom=597.9` (<=640); `btnRow` `top=553.9`.
- counts BEFORE 86 FAIL / 57 WARN → AFTER 85 FAIL / 51 WARN; `fold-action@320` 1→0.

**`fold-cut` @ 320x640**
- selector(s): `div.wrap > div.hero__grid > div.hero__text > p.hero__lead` + `... p.hero__lead > code` ("gamecomposer.yml")
- BEFORE: **WARN** x2 @320 — *"a line of the hero text is sliced by the bottom of the first screen"*. Measured `p.hero__lead` `bottom=790.7` on 640px screen.
- AFTER: **PASS / not recorded**. Measured `p.hero__lead` `bottom=539.9` (<=640); `h1` not relevant; `gamecomposer.yml` inline `<code>` inside lead not sliced.
- `fold-cut@320` 2→0.

## Scoped change (`<=359px` only)
New `@media (max-width: 359px)` block appended at end of `landing/assets/page.css`:
```
main > section.hero { padding-top: 52px; padding-bottom: 16px; }
.hero__stage { padding: 10px 12px; }
.hero__logo { width: min(58%, 190px); }
.hero h1 { font-size: clamp(32px, 9vw, 34px); line-height: 1.08; }
.hero__lead { font-size: 15px; line-height: 1.45; margin-top: 14px; }
.hero .btn-row { margin-top: 14px; }
.hero__proof { margin-top: 10px; }
```
Appended last so it wins specificity/source-order ties inside `<=359px`; does nothing at 360/390/1440. `h1` min kept at 32px > h2 30px to avoid regressing `heading-scale` (checked: no `heading-scale` regression). No `!important`, no markup, no JS, no asset, no copy/feature change. Preserved 390 composition (@390 `heroH` 1351, `fold-action` still PASS; only intentional `hero-screen` SR-1 remains) and desktop 1440 (`heroH` 1447; `hero-screen` intentional only).

## Evidence
- Screenshots re-run at 320x640 / 390x844 / 1440x900 full + top:
  - `item235-fold-before/` (pass-2 state before this fix), `item235-fold-after/` (after), and refreshed `item235-after/`; baseline `item235-before/`.
- `item235-fold-checks/before-report.json`, `item235-fold-checks/after-report.json` (full per-check).
- `item235-checks/` (earlier pass-2 baseline/after).

## Re-ran checks (results)
- `consistency.mjs ... 1440,390,320` full: **86/57 → 85/51 FAIL/WARN** vs pass-2; `fold-action@320` 1→0; `fold-cut@320` 2→0; `empty-visual` WARN 1→0; `photo-repeat` WARN −1; no new FAIL; no `heading-scale` regression; no horizontal overflow; no `container-edges` regression (nav-lopsided change NOT re-added); `tap-size` PASS; `centre-axis` PASS; `nav` lopsided WARN unchanged; `off-grid` `ul.facts` unchanged; `hero-screen` SR-1 + section-rhythm @390 unchanged (intentional); `text-contrast` `p.hero__proof` unchanged; taste/editorial FAILs unchanged.
- 320x640 specifically: `fold-action` PASS, `fold-cut` PASS, `heading-scale` PASS, `tap-size` PASS, `off-viewport` PASS, `spill` PASS, `collide` PASS, `container-edges` left line PASS, no console errors, `data-ready=1`. (Proof secondary line may sit a few px past fold; not `fold-cut`/`fold-action`; `hero-screen` intentional.)

## Changed files (cumulative working tree)
- `landing/assets/page.css` (only tracked change): first-pass 320 nav/tap + `.keys li{text-align:center}` + this `@media(max-width:359px)` hero-fold block.
- Added evidence dirs `item235-fold-before/`, `item235-fold-after/`, `item235-fold-checks/`.
- Updated this report. No `system.css`/`system.js`/`index.html`/assets. Not pushed; not deployed.

## Remaining non-actionable / intentional gaps (unchanged)
1. `hero-screen` SR-1 @390/1440 + intentional `hero__shot`; page `height:auto;min-height:0`.
2. Section-rhythm SR-2 `section-height`, SR-3 `section-air`, SR-4 `one-section`, SR-6 `container-edges`, `section-tile`, `section-gaps`, SR-7 `row-lines`, SR-8 `split-pair`; conflicts documented content-sized rhythm. NOT auto-fixed.
3. `off-grid` `ul.facts` hanging-bullet indent (+1.4em).
4. `nav` lopsided WARN (44px toggle inner mark 13px inset); attempted shift regressed `container-edges`, reverted.
5. `text-contrast` `p.hero__proof` `#576162`/`#f5f7f0` 5.91:1<7 (AA 4.5 passes; taste wants 7); not a mobile-only issue.
6. `fold-cut` at >=360 not present; `fold-action`@390 already PASS; no changes made >=360.
7. Taste/editorial FAILs unchanged (`no-visual`, `text-only`, `card-family`, `visual-caption`, `copy-*`, `photo-*`, `grounds`, `focus-visible`, `cta`, `card-*`, etc.).
8. `hero-screen`/`fold-*` recorded at 1440 too; intentional/out of scope.
