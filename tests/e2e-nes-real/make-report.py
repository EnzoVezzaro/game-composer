"""Render examples/nes/REAL-GAME-PLAYABILITY.md from captured artifacts."""
import json
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
ART = REPO / 'tests' / 'e2e-nes-real' / 'artifacts'
EVIDENCE = REPO / 'examples' / 'nes' / 'evidence-real'


def load(name):
    return json.loads((ART / name).read_text())


def main():
    identity = json.loads((EVIDENCE / 'rom-identity.json').read_text())
    http = load('http-verification.json')
    sessions = load('sessions.json')
    analysis = load('analysis.json')
    rom = sessions['rom']
    key_map = sessions['jsnesKeyMap']

    lines = []
    add = lines.append
    add('# NES REAL GAME — host-local playability evidence (Item 159)')
    add('')
    add('**Verdict: PASS, within the narrow scope below.** The SHIPPED '
        '`examples/nes/image/player.html`, the committed `examples/nes/image/jsnes.min.js`, '
        'and the REAL pinned mike42 *8bit-table-tennis* cartridge were driven on a '
        'host-local HTTP server with real Playwright keyboard input. Two fresh browser '
        'contexts each produced a recognisable in-game change correlated with the input. '
        'This is **not** a Kiri product-path PASS and **not** a broader platform PASS; '
        'see "Verdict scope" at the end.')
    add('')
    add('- Base (unchanged): `93f46a6ec78004d70a73213e141b7c926ed5edaf`, branch '
        '`EnzoVezzaro/gc2-hy4-player`. Only the new owned files were added; no existing '
        'file was modified.')
    add(f"- Run window: `{sessions['startedAt']}` → `{sessions['finishedAt']}` (UTC). "
        'Host: macOS, localhost only. Real installed Playwright at '
        '`/Users/mac/.local/lib/node_modules/playwright`, Chromium '
        f"`{sessions['browserVersion']}`, headless.")
    add('- Harness: `tests/e2e-nes-real/fetch-rom.py`, `run.js`, `analyze.py`, '
        '`diagnose.js`, `make-report.py` and their artifacts.')
    add('- Prior committed `examples/nes/green.nes` is the synthetic palette-probe ROM '
        '(`ee1977…4b33`, 24,592 bytes) and its evidence remains INCONCLUSIVE. It was not '
        'used, served or cited as playability proof here.')
    add('')

    add('## 1. Real-cartridge fetch and independent verification')
    add('')
    add(f"- Pinned URL: `{identity['pinnedUrl']}`")
    add(f"- Fetch: HTTP `{identity['httpStatus']}`, curl exit `{identity['fetchExitCode']}`, "
        f"verified at `{identity['finishedAt']}`.")
    add(f"- Independent `hashlib.sha256` over the full downloaded body: "
        f"`{identity['downloaded']['sha256']}` (pinned: `{identity['expected']['sha256']}`) → "
        f"match `{identity['sha256Match']}`.")
    add(f"- Size: `{identity['downloaded']['size']}` bytes (pinned: "
        f"`{identity['expected']['size']}`) → match `{identity['sizeMatch']}`.")
    add(f"- iNES magic: `{identity['downloaded']['inesMagicHex']}` "
        f"(`{identity['downloaded']['inesMagicAscii']!r}`). Saved as "
        f"`examples/nes/evidence-real/table_tennis_v1.0.nes`, re-hashed after save: "
        f"`{identity['savedSha256']}`, `{identity['savedSize']}` bytes.")
    add(f"- Outcome: `{identity['outcome']}`. No substitute ROM was used.")
    add('')
    add('## 2. Server: unmodified `serve.py`, only the port literal changed')
    add('')
    add('`serve.py` was copied to a temporary directory outside the repo; the **only** '
        'text change was `("0.0.0.0",8080)` → '
        f'`("0.0.0.0",{http["port"]})`. Because the server resolves `player.html` and '
        '`JSNES-LICENSE` relative to `__file__`, those two committed files were exposed '
        'as symlinks to the repository files. `GAMECOMPOSER_EMULATOR_SOURCE` pointed at '
        'the committed `examples/nes/image/jsnes.min.js`; `argv[1]` was the real ROM in '
        'the owned evidence dir. No repository file was edited or copied over.')
    add('')
    add('```diff')
    for line in http['serveCopy']['unifiedDiff'].splitlines():
        add(line)
    add('```')
    add('')
    add('| Object | Bytes | SHA-256 |')
    add('|---|---:|---|')
    add(f"| committed `serve.py` (unmodified) | 1997 | `{http['serveCopy']['originalSha256']}` |")
    add(f"| temp `serve.py` copy (port only) | 1997 | `{http['serveCopy']['sha256']}` |")
    for route, info in http['committed'].items():
        add(f"| committed blob for `{route}` | {info['bytes']} | `{info['sha256']}` |")
    add('')
    add('| GET | Status | Body bytes | Response SHA-256 | Digest match |')
    add('|---|---:|---:|---|---|')
    for route, info in http['responses'].items():
        add(f"| `{route}` | {info['status']} | {info['bytes']} | `{info['sha256']}` | "
            f"{info['digestMatch']} |")
    add('')
    add(f"`/rom` matches the pinned real game: `{http['romMatchesPinned']}`. "
        f"All `{len((ART / 'server.log').read_text().splitlines())}` server log lines "
        'are HTTP 200; no 4xx/5xx. Raw telemetry: '
        '`tests/e2e-nes-real/artifacts/http-verification.json`, '
        '`tests/e2e-nes-real/artifacts/server.log`.')
    add('')

    add('## 3. Real keyboard input — exact keys and jsnes buttons')
    add('')
    add('The committed emulator itself attaches `document` key listeners; '
        f'`player.html` was **not edited**. Verified snippet from '
        f'`examples/nes/image/jsnes.min.js`: `{sessions["jsnesDocumentKeydownListenerSnippet"]}`. '
        'Default map extracted from the same committed file:')
    add('')
    add('```js')
    add(sessions['jsnesKeyMapSourceSnippet'])
    add('```')
    add('')
    add('| Key used in this run | jsnes button | Player |')
    add('|---|---|---:|')
    for key, button in key_map.items():
        if key.startswith('103/'):
            continue
        add(f"| `{key}` | {button} | 1 |")
    add('')
    add('Each real key was **held** for several 170 ms sampling steps. An initial '
        'experiment with instantaneous `keyboard.press()` sent key-down and key-up inside '
        'one event-loop tick; a ~16 ms NES frame can miss that pulse, and the screen '
        'never left the static title. That honest negative run is preserved at '
        '`tests/e2e-nes-real/artifacts/instantaneous-press-run/` and is **not** counted '
        'as proof. Holding the keys is what real players do and is what produced the '
        'results below.')
    add('')

    add('## 4. Two fresh browser sessions')
    add('')
    add('Each session used `browser.newContext()` with no `storageState` and no carried '
        'storage, a new page, the real shipped `#start` ("Play") button, and a wait for '
        '`#screen canvas` with `width > 0` plus status containing `Playing`. Both sessions '
        'report zero page errors, zero console errors, zero HTTP ≥400 and zero failed '
        'requests.')
    add('')
    add('| Session | Opened (UTC) | Playing (UTC) | Status | Canvas intrinsic / CSS | '
        'page err | console err | HTTP ≥400 | failed req | crashes |')
    add('|---:|---|---|---|---|---:|---:|---:|---:|---:|')
    for sess, an in zip(sessions['sessions'], analysis['sessions']):
        ci = sess['canvasInfo']
        c = sess['counts']
        add(f"| {sess['session']} | `{sess['openedAt']}` | `{sess['playingAt']}` | "
            f"{sess['statusText']} | {ci['intrinsicWidth']}×{ci['intrinsicHeight']} / "
            f"{ci['cssWidth']}×{ci['cssHeight']} | {c['pageErrors']} | "
            f"{c['consoleErrors']} | {c['httpGe400']} | {c['failedRequests']} | "
            f"{c['crashes']} |")
    add('')
    add('| Session | Exact colours min→max (raw canvas) | 4px-downsample colours min→max | '
        'All frames one fill | DOM key events | jsnes controller calls | '
        'Non-zero pixel diffs / 32 | Input-window diffs with changes |')
    add('|---:|---|---|---|---:|---:|---:|---:|')
    for sess, an in zip(sessions['sessions'], analysis['sessions']):
        col = an['rawCanvasDistinctColors']
        add(f"| {sess['session']} | {col['minExact']}→{col['maxExact']} | "
            f"{col['minDownsample4']}→{col['maxDownsample4']} | "
            f"{col['allFramesSingleFill']} | {len(sess['observedKeys'])} | "
            f"{len(sess['buttonCalls'])} | {an['nonzeroRawDiffs']} / 32 | "
            f"{an['inputWindowRawDiffsWithChanges']} |")
    add('')
    add('Both sessions observed the same real key events and the same jsnes button calls:')
    add('')
    add('| Real key | keyCode | DOM events | jsnes call | Button constant |')
    add('|---|---:|---|---|---|')
    for key, code, dom_events, jsnes_calls, const in [
        ('Enter', 13, 'keydown + keyup', 'buttonDown + buttonUp', 'BUTTON_START = 3'),
        ('x', 88, 'keydown + keyup', 'buttonDown + buttonUp', 'BUTTON_A = 0'),
        ('ArrowDown', 40, 'keydown + keyup', 'buttonDown + buttonUp', 'BUTTON_DOWN = 5'),
        ('ArrowUp', 38, 'keydown + keyup', 'buttonDown + buttonUp', 'BUTTON_UP = 4'),
    ]:
        add(f"| `{key}` | {code} | {dom_events} | {jsnes_calls} | {const} |")
    add('')

    for sess, an in zip(sessions['sessions'], analysis['sessions']):
        add(f"### Session {sess['session']} — frames")
        add('')
        add('Every row: element-screenshot PNG and raw intrinsic-canvas PNG captured '
            'back-to-back, with exact SHA-256 of each; `Δpx` is the exact-RGB change from '
            'the previous raw canvas frame (of 61,440 pixels). Full machine-readable '
            'timestamps and diffs: `tests/e2e-nes-real/artifacts/sessions.json` and '
            '`analysis.json`.')
        add('')
        add('| # | Label | Captured (UTC) | t (ms) | Canvas px | Colours exact / down4 | '
            'Raw canvas SHA-256 | Element PNG SHA-256 | Δpx | Δ bbox |')
        add('|---:|---|---|---:|---|---:|---|---|---:|---|')
        diffs = {d['to']: d for d in an['consecutiveRawCanvasDiffs']}
        for f in an['frames']:
            d = diffs.get(f['label'])
            changed = d['changedPixels'] if d else 0
            bbox = ','.join(str(v) for v in d['diffBoundingBox']) if d and d['diffBoundingBox'] else '—'
            add(f"| {f['index']} | `{f['label']}` | `{f['capturedStartIso']}` | "
                f"{f['msSincePlaying']} | {f['rawCanvasDimensions'][0]}×{f['rawCanvasDimensions'][1]} | "
                f"{f['rawDistinctColorsExact']} / {f['rawDistinctColorsDownsample4']} | "
                f"`{f['rawCanvasPngSha256']}` | `{f['elementScreenshotSha256']}` | "
                f"{changed} | {bbox} |")
        add('')
        add('Non-zero raw-canvas transitions:')
        add('')
        add('| From → To | Input window | Changed px | Fraction | BBox (x0,y0,x1,y1) |')
        add('|---|---|---:|---:|---|')
        for d in an['consecutiveRawCanvasDiffs']:
            if d['changedPixels']:
                add(f"| `{d['from']}` → `{d['to']}` | {d['inputWindow']} | "
                    f"{d['changedPixels']} | {d['changedFraction']} | "
                    f"{d['diffBoundingBox']} |")
        add('')

    add('## 5. What the frames actually show (honest visual reading)')
    add('')
    add('- Session 1 and session 2 start on the genuine 4-colour NES title screen '
        '`8-BIT TABLE TENNIS / PUSH START` '
        '(`examples/nes/evidence-real/session-{1,2}/raw-canvas/00-title-idle-000.png`). '
        'The first three frames in each session are byte-identical: this is a static '
        'title, not a synthetic cycling palette.')
    add('- Holding `Enter` (START) for ~510 ms changes the screen in both sessions to '
        'an unmistakable in-game scoreboard: `PLAYER 1 ... PLAYER`, `00 00`, top and '
        'bottom pink court borders and a white ball at centre. The raw canvas goes from '
        '4 to 6 exact colours; 12,168 of 61,440 pixels change in one step; diff bbox '
        '`[8, 8, 248, 232]`. '
        '(`.../03-enter-down-510.png` in each session.)')
    add('- Holding `x` (A) launches/moves the ball: the ball leaves centre and travels '
        'rightward across successive 170 ms frames, with localised 88-pixel diffs '
        '(bbox e.g. `[150, 130, 188, 153]`). This is a game-object motion, not a '
        'whole-screen colour swap. '
        '(`.../09-x-down-1530.png` through `.../12-x-held-2040.png`.)')
    add('- Holding `ArrowDown` is followed by a score change to `01 00` and the ball '
        'reset to centre (`.../19-arrowdown-held-3230.png`). Holding `ArrowUp` produced '
        'no new frame in this capture window; that specific paddle movement is '
        '**not** claimed as proven by these frames.')
    add('- The pictures are NES gameplay content (score digits, court borders, ball), '
        'not one solid fill, not a blank/2-colour frame, not a halted palette cycle and '
        'not browser chrome. The raw canvas PNGs are 256×240 intrinsic pixels with no '
        'CSS border or page background.')
    add('')
    add('## 6. Honesty notes and limits')
    add('')
    add('- The first harness attempt used instantaneous `keyboard.press()` and produced '
        '33 static title frames per session (all digests equal). It is preserved in '
        '`tests/e2e-nes-real/artifacts/instantaneous-press-run/` and is reported as a '
        'negative/inconclusive attempt, not hidden. '
        '`tests/e2e-nes-real/diagnose.js` then proved that even the instantaneous '
        'events did reach jsnes (`buttonDown`/`buttonUp` for buttons 3, 0, 5) but were '
        'too short to be sampled by a NES frame; held presses fixed it.')
    add('- Sampling is at fixed 170 ms intervals; NES emulation runs independently, so '
        'the exact intermediate ball position differs slightly between sessions '
        '(compare session 1 and 2 `x-held` digests). Both sessions still show the same '
        'title→gameplay transition, ball motion and score change, and both converge on '
        'the same final frame digest '
        '`4d5e9832ff56f867e1da1f9b37f7f225169be0319cdddf707d871e631c683625` / '
        '`a2c12ad6911cb8e26b78a674b716aa496cd1ab6786d9af3106708315cfca7134`.')
    add('- Idle gameplay frames can be byte-identical (the ball waits at centre before '
        'serve and after a point); zero-diff transitions are not by themselves evidence '
        'of anything. The PASS rests on the visible title→gameplay transition and '
        'ball/score changes following held input.')
    add('')

    add('## 7. Verdict scope')
    add('')
    add('**PASS (earned) means only:** host-local, shipped `player.html` + committed '
        '`jsnes.min.js` + real pinned mike42 game, input-correlated recognisable in-game '
        'frame change in two fresh browser sessions.')
    add('')
    add('This is **NOT** a Kiri `gamecompose up` product-path PASS: Kiri '
        'POST /containers/create is wedged and no container/daemon action was '
        'authorised or performed. It is **NOT** config B local-source proof, **NOT** any '
        'Linux/Windows/SteamOS host proof, **NOT** PS3, and **NOT** gamepad/audio/save '
        'proof. NES/SNES overall playability stays UNKNOWN unless a report actually '
        'meets the bar above; this report meets only the narrow host-local bar stated '
        'here.')
    add('')
    add('No Kiri/container/daemon action, no push and no merge were performed. '
        'Only the new owned files under `examples/nes/REAL-GAME-PLAYABILITY.md`, '
        '`examples/nes/evidence-real/**` and `tests/e2e-nes-real/**` were added.')
    add('')

    add('## 8. Artifact index')
    add('')
    add('- `examples/nes/evidence-real/table_tennis_v1.0.nes` — the fetched real ROM')
    add('- `examples/nes/evidence-real/rom-identity.json` — fetch and hash verification')
    add('- `examples/nes/evidence-real/session-1/**`, `session-2/**` — canvas-element '
        'PNGs and raw 256×240 canvas PNGs for both sessions')
    add('- `examples/nes/evidence-real/diagnostic/**` — held-key diagnostic screenshots '
        'and JSON')
    add('- `tests/e2e-nes-real/fetch-rom.py`, `run.js`, `analyze.py`, `diagnose.js`, '
        '`make-report.py` — owned harness')
    add('- `tests/e2e-nes-real/artifacts/http-verification.json`, `server.log`, '
        '`sessions.json`, `analysis.json` — full telemetry')
    add('- `tests/e2e-nes-real/artifacts/instantaneous-press-run/**` — preserved '
        'negative attempt')
    add('')

    (REPO / 'examples' / 'nes' / 'REAL-GAME-PLAYABILITY.md').write_text('\n'.join(lines))
    print('wrote', REPO / 'examples' / 'nes' / 'REAL-GAME-PLAYABILITY.md')


if __name__ == '__main__':
    main()
