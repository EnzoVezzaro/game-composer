// Player-shell overlay contrast audit (real Chromium via Electron).
// Loads a generated Kitty player page, paints a dark, a bright, a grey and a
// lime "game frame" behind the overlay, then forces every overlay control into
// normal / hover / focus-visible / active / pressed / disabled and measures:
//   text      text colour vs the composited fill behind it        >= 4.5:1
//   boundary  the control's edge vs what surrounds it              >= 3:1
//             (border, fill or the dark halo ring, whichever is best,
//              and the halo must itself separate from the border)
//   ring      focus outline vs the colour on both sides of it      >= 3:1
//
//   npx electron scripts/contrast-audit/player-shell.cjs <outJson> [<shotDir>]
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { app, BrowserWindow } = require('electron');

const args = process.argv.slice(2).filter((a) => !a.startsWith('-') && !a.endsWith('player-shell.cjs') && a !== '.');
const outJson = path.resolve(args[0] || 'player-shell-contrast.json');
const shotDir = args[1] ? path.resolve(args[1]) : null;
const ROOT = path.resolve(__dirname, '..', '..', '..');
const PAGE = path.join(ROOT, process.env.PLAYER_PAGE || 'templates/02-nes-local-homebrew/image/player.html');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'gc-player-contrast-')));

const FRAMES = { dark: '#000000', bright: '#ffffff', grey: '#808080', lime: '#c7f144' };
const CONTROLS = ['#toggle-controls', '#start', '#reset', '#save', '#load', '#mute', '#speed', '#fullscreen', '#screenshot', '#help', '#slot', '#virtual-pad button'];
const STATES = ['normal', 'hover', 'focus-visible', 'active', 'pressed', 'disabled'];

const MEASURE = String.raw`(() => {
  const parse = (v) => { const m = String(v).match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const blend = (t, b) => ({ r: t.r * t.a + b.r * (1 - t.a), g: t.g * t.a + b.g * (1 - t.a), b: t.b * t.a + b.b * (1 - t.a), a: 1 });
  const ch = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const lum = (c) => 0.2126 * ch(c.r) + 0.7152 * ch(c.g) + 0.0722 * ch(c.b);
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const hex = (c) => '#' + [c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  const frame = parse(getComputedStyle(document.getElementById('audit-frame')).backgroundColor);
  // Composite backgrounds from the frame up to (and including) el. Gradients
  // count as their darkest/lightest stop, whichever is worse (both measured).
  function fillsUnder(el, includeSelf) {
    const chain = [];
    for (let n = includeSelf ? el : el.parentElement; n && n.nodeType === 1; n = n.parentElement) chain.push(n);
    let fills = [frame];
    for (const n of chain.reverse()) {
      const s = getComputedStyle(n);
      if (n.id === 'stage' || n === document.body || n === document.documentElement) continue;
      const stops = s.backgroundImage && s.backgroundImage !== 'none' ? [...s.backgroundImage.matchAll(/rgba?\([^)]+\)/g)].map((m) => parse(m[0])) : [];
      const bg = parse(s.backgroundColor);
      const layers = stops.length ? stops : (bg && bg.a > 0 ? [bg] : []);
      if (!layers.length) continue;
      fills = fills.flatMap((f) => layers.map((l) => blend(l, f)));
    }
    return fills;
  }
  function halo(s) { const m = s.boxShadow && s.boxShadow !== 'none' ? parse(s.boxShadow) : null; return m && m.a > 0 ? m : null; }
  window.__measure = (el) => {
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || !el.getClientRects().length) return null;
    const own = fillsUnder(el, true);
    const outside = fillsUnder(el, false);
    const text = parse(s.color);
    const textRatio = Math.min(...own.map((f) => ratio(text, f)));
    const border = parseFloat(s.borderTopWidth) > 0 ? parse(s.borderTopColor) : null;
    const h = halo(s);
    const edges = [border, own[0], h].filter(Boolean);
    const boundary = Math.min(...outside.map((o) => Math.max(...edges.map((e) => ratio(e.a < 1 ? blend(e, o) : e, o)))));
    const haloSeparates = !h || !border || ratio(h, border) >= 3;
    let ring = null;
    if (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) {
      const oc = parse(s.outlineColor);
      // With a halo the ring sits between halo layers; otherwise between the
      // surrounding fill (outside) and the gap (also outside, offset > 0).
      const sides = h ? [h] : outside;
      ring = Math.min(...sides.map((o) => ratio(oc, o)));
    }
    return { text: hex(text), fill: own.map(hex), outside: outside.map(hex), textRatio: +textRatio.toFixed(2),
      boundary: +boundary.toFixed(2), haloSeparates, ring: ring === null ? null : +ring.toFixed(2),
      opacity: Number(s.opacity) };
  };
  return true;
})()`;

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1100, height: 760, show: false, webPreferences: { sandbox: true } });
  await win.loadFile(PAGE).catch(() => {});
  const js = (code) => win.webContents.executeJavaScript(code, true);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const dbg = win.webContents.debugger;
  dbg.attach('1.3');
  await dbg.sendCommand('DOM.enable');
  await dbg.sendCommand('CSS.enable');
  await wait(600);
  await js(`(() => {
    const f = document.createElement('div'); f.id = 'audit-frame';
    f.style.cssText = 'position:fixed;inset:0;z-index:0;background:#000';
    document.getElementById('stage').prepend(f);
    const st = document.createElement('style'); st.textContent = '*{transition:none!important;animation:none!important} #screen,#game{opacity:0}';
    document.head.appendChild(st);
    document.body.dataset.controls = 'shown';
    const c = document.getElementById('controls'); if (c) { c.hidden = false; c.removeAttribute('aria-hidden'); }
    const s = document.getElementById('start'); if (s) s.textContent = 'Pause';
    return true; })()`);
  await js(MEASURE);

  const report = { generatedAt: new Date().toISOString(), page: path.relative(ROOT, PAGE), thresholds: { text: 4.5, boundary: 3, ring: 3 }, results: [], failures: [] };
  const nodeIds = async (selector) => {
    const { root } = await dbg.sendCommand('DOM.getDocument', { depth: -1 });
    try { return (await dbg.sendCommand('DOM.querySelectorAll', { nodeId: root.nodeId, selector })).nodeIds; } catch { return []; }
  };
  for (const [frameName, color] of Object.entries(FRAMES)) {
    await js(`document.getElementById('audit-frame').style.background = '${color}'; true`);
    for (const selector of CONTROLS) {
      const ids = (await nodeIds(selector)).slice(0, selector.includes('virtual-pad') ? 1 : 1);
      if (!ids.length) continue;
      for (const state of STATES) {
        const forced = { hover: ['hover'], 'focus-visible': ['focus', 'focus-visible'], active: ['active', 'hover'] }[state] || [];
        for (const nodeId of ids) await dbg.sendCommand('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: forced });
        const sel = JSON.stringify(selector);
        await js(`(() => { const el = document.querySelector(${sel});
          if (${state === 'pressed'}) { el.setAttribute('aria-pressed', 'true'); el.dataset.pressed = 'true'; }
          if (${state === 'disabled'}) el.disabled = true; return true; })()`);
        const m = await js(`window.__measure(document.querySelector(${sel}))`);
        await js(`(() => { const el = document.querySelector(${sel}); el.removeAttribute('aria-pressed'); delete el.dataset.pressed; el.disabled = false; return true; })()`);
        for (const nodeId of ids) await dbg.sendCommand('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] });
        if (!m) continue;
        const row = { frame: frameName, control: selector, state, ...m };
        const problems = [];
        if (m.textRatio < 4.5) problems.push(`text ${m.textRatio}`);
        if (m.boundary < 3) problems.push(`boundary ${m.boundary}`);
        if (!m.haloSeparates) problems.push('halo does not separate from border');
        if (state === 'focus-visible' && (m.ring === null || m.ring < 3)) problems.push(`focus ring ${m.ring}`);
        if (m.opacity < 1) problems.push(`opacity ${m.opacity}`);
        row.pass = problems.length === 0;
        report.results.push(row);
        if (!row.pass) report.failures.push({ frame: frameName, control: selector, state, problems });
      }
    }
    if (shotDir) {
      fs.mkdirSync(shotDir, { recursive: true });
      // Representative capture: Pause hovered, Mute pressed, Save disabled, Reset focused.
      const set = async (selector, forced) => { for (const id of await nodeIds(selector)) await dbg.sendCommand('CSS.forcePseudoState', { nodeId: id, forcedPseudoClasses: forced }); };
      await set('#start', ['hover']); await set('#reset', ['focus', 'focus-visible']); await set('#toggle-controls', ['focus', 'focus-visible']);
      await js(`document.getElementById('mute')?.setAttribute('aria-pressed','true'); document.getElementById('save') && (document.getElementById('save').disabled = true); true`);
      await wait(120);
      const image = await win.webContents.capturePage();
      fs.writeFileSync(path.join(shotDir, `overlay-${frameName}.png`), image.toPNG());
      await set('#start', []); await set('#reset', []); await set('#toggle-controls', []);
      await js(`document.getElementById('mute')?.removeAttribute('aria-pressed'); document.getElementById('save') && (document.getElementById('save').disabled = false); true`);
    }
  }
  report.summary = { measured: report.results.length, failing: report.failures.length };
  fs.mkdirSync(path.dirname(outJson), { recursive: true });
  fs.writeFileSync(outJson, JSON.stringify(report, null, 1) + '\n');
  console.log(`[player-contrast] ${report.summary.measured} measurements, ${report.summary.failing} failing -> ${outJson}`);
  for (const f of report.failures) console.log('  FAIL', f.frame, f.control, f.state, f.problems.join('; '));
  app.exit(report.failures.length ? 2 : 0);
});
