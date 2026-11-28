// Per-test profiles: which manifest the app opens, how the player is started,
// and which keyboard keys carry the controls.mapping buttons (Start, D-pad, A).
const has = (urls, pattern) => urls.some((url) => pattern.test(url));

const EJS_FRAME = `(() => {
  const f = window.EJS_emulator && EJS_emulator.gameManager && EJS_emulator.gameManager.functions
    && EJS_emulator.gameManager.functions.getFrameNum;
  return typeof f === 'function' ? f() : null;
})()`;

const PROFILES = {
  snes: {
    id: 'snes-pocket-bugs',
    title: 'Test 1 (SNES substitute): Pocket Bugs homebrew, EmulatorJS 4.2.3 snes9x',
    configPath: 'examples/snes/gamecomposer.yml',
    open: { kind: 'file', path: 'examples/snes/gamecomposer.yml' },
    service: 'snes',
    canvas: '#game canvas',
    mapping: { a: 'south', b: 'east', start: 'start', dpad: 'dpad' },
    frameCounter: EJS_FRAME,
    settleMs: 4000,
    intervalMs: 7000,
    // EmulatorJS default keyboard layout for player 1: Enter=START, z=A (index 8), arrows=D-pad.
    inputs: [
      { control: 'start', key: 'Enter', hold: 150 },
      { wait: 1500 },
      { control: 'a', key: 'z', hold: 150 },
      { wait: 1200 },
      { control: 'dpad.up', key: 'ArrowUp', hold: 1500 },
      { control: 'dpad.right', key: 'ArrowRight', hold: 1000 },
    ],
    async prepare(page, record) {
      const start = page.locator('.ejs_start_button');
      await start.waitFor({ state: 'visible', timeout: 60_000 });
      record.steps.push({ step: `click EmulatorJS "${(await start.innerText()).trim()}"`, at: new Date().toISOString() });
      // Trusted clicks only. If the mousedown scrolls the page, the click lands on
      // the parent and EmulatorJS ignores it; a second real click then works.
      record.startClicks = [];
      for (let attempt = 1; attempt <= 3; attempt++) {
        if (!(await start.isVisible().catch(() => false))) break;
        await start.click();
        record.startClicks.push({ attempt, at: new Date().toISOString() });
        const begun = await page.waitForFunction(() => window.EJS_emulator && (EJS_emulator.started
          || !document.querySelector('.ejs_start_button')), null, { timeout: 5_000 }).then(() => true, () => false);
        if (begun) break;
      }
      try {
        await page.waitForFunction(() => window.EJS_emulator && EJS_emulator.started && !EJS_emulator.paused, null, { timeout: 90_000 });
      } catch (error) {
        record.prepareFailure = await page.evaluate(() => ({
          started: window.EJS_emulator && EJS_emulator.started, paused: window.EJS_emulator && EJS_emulator.paused,
          failedToStart: window.EJS_emulator && EJS_emulator.failedToStart, visibility: document.visibilityState,
          hasFocus: document.hasFocus(), text: document.querySelector('#game') && document.querySelector('#game').innerText.slice(0, 400),
        })).catch((e) => ({ error: String(e) }));
        throw new Error(`EmulatorJS did not start: ${JSON.stringify(record.prepareFailure)}`);
      }
    },
    stateProbe: `(() => ({
      started: EJS_emulator.started, paused: EJS_emulator.paused, failedToStart: EJS_emulator.failedToStart,
      ejsVersion: EJS_emulator.ejsVersion, core: window.EJS_core, gameUrl: EJS_emulator.config && EJS_emulator.config.gameUrl,
      frameNum: ${EJS_FRAME},
      keyMap: (() => { const c = EJS_emulator.defaultControllers && EJS_emulator.defaultControllers[0];
        return c ? Object.fromEntries(Object.entries(c).filter(([k]) => ['3','4','5','6','7','8'].includes(k))
          .map(([k, v]) => [k, v && (v.value || v.key || v)])) : null; })(),
    }))()`,
    authenticity(record) {
      const urls = record.playerResources || [];
      const rom = has(urls, /\/rom$/);
      const core = has(urls, /snes9x/i);
      const ok = rom && core && record.playerState?.started === true;
      return { ok, romRequested: rom, coreLoaded: core, reason: ok ? 'snes9x core loaded and /rom fetched' : 'player did not load the snes9x core and the ROM' };
    },
  },
  nes: {
    id: 'nes-table-tennis',
    title: 'Test 2 (NES): 8-Bit Table Tennis, jsnes 2.1.0',
    configPath: 'templates/02-nes-local-homebrew/gamecomposer.yml',
    open: { kind: 'template', id: '02-nes-local-homebrew' },
    service: 'nes',
    canvas: '#screen canvas',
    mapping: { a: 'south', b: 'east', start: 'start', dpad: 'dpad' },
    frameCounter: null,
    settleMs: 3000,
    intervalMs: 6000,
    // jsnes.Browser keyboard layout used by the player: arrows=D-pad, x=A, z=B, Enter=Start.
    inputs: [
      { control: 'start', key: 'Enter', hold: 200 },
      { wait: 1500 },
      { control: 'a', key: 'x', hold: 200 },
      { wait: 800 },
      { control: 'dpad.up', key: 'ArrowUp', hold: 1200 },
      { control: 'dpad.down', key: 'ArrowDown', hold: 800 },
    ],
    async prepare(page, record) {
      await page.locator('#start').waitFor({ state: 'visible', timeout: 30_000 });
      record.steps.push({ step: 'click player "Play"', at: new Date().toISOString() });
      await page.locator('#start').click();
      await page.locator('#screen canvas').waitFor({ state: 'visible', timeout: 30_000 });
    },
    stateProbe: `(() => ({
      jsnesGlobal: typeof window.jsnes, title: document.title,
      status: document.querySelector('#status') && document.querySelector('#status').textContent,
      scripts: [...document.scripts].map((s) => s.src || '(inline)'),
    }))()`,
    authenticity(record) {
      const urls = record.playerResources || [];
      const rom = has(urls, /\/rom$/);
      const emulator = has(urls, /\/jsnes\.js$/) || record.playerState?.jsnesGlobal === 'object';
      const ok = rom && emulator;
      return {
        ok, romRequested: rom, emulatorLoaded: emulator,
        reason: ok ? 'jsnes loaded and /rom fetched'
          : 'player page never loads jsnes or requests /rom: the canvas is a hand-written JS paddle game, not the 8-Bit Table Tennis ROM under jsnes',
      };
    },
  },
};

module.exports = { PROFILES };
