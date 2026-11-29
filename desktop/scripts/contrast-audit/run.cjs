// Contrast audit in the real app. Boots the guarded QA app (qa-launch.cjs:
// up/stop/down blocked) with a throwaway userData folder, walks every view in
// every theme the Settings page offers (light, dark, system with the OS in
// light and in dark), injects axe-core plus page-audit.js and records:
//   - axe color-contrast / link-in-text-block violations and incompletes
//   - computed-style pairs axe misses (selection, placeholder, pseudo text,
//     control boundaries, status dots)
//   - hover / focus-visible / active states forced through the DevTools
//     protocol (CSS.forcePseudoState), re-measured with axe + focus rings
// and writes JPEG screenshots of light and dark.
//
//   GC_QA_SIMULATED_STATUS=1 npx electron scripts/contrast-audit/run.cjs <outJson> [<shotDir>]
//   CONTRAST_THEMES=light,dark  CONTRAST_ACCENTS=lime,mint  CONTRAST_VIEWS=studio,worlds  (optional filters)
//   CONTRAST_SHOT_ACCENT_VIEWS=studio,settings-appearance  views captured for non-lime accents
// Report keys are "<theme>/<accent>" (accents from Settings › Appearance).
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { app, nativeTheme } = require('electron');

const args = process.argv.slice(2).filter((a) => !a.startsWith('-') && !a.endsWith('run.cjs') && a !== '.');
const outJson = path.resolve(args[0] || 'contrast-audit.json');
const shotDir = args[1] ? path.resolve(args[1]) : null;
const USER_DATA = process.env.GC_QA_USER_DATA ? path.resolve(process.env.GC_QA_USER_DATA) : fs.mkdtempSync(path.join(os.tmpdir(), 'gc-contrast-qa-'));
app.setPath('userData', USER_DATA);
require('../qa-launch.cjs');

const OWNED_ROOTS = [USER_DATA, process.env.GAMECOMPOSER_DATA_DIR].filter(Boolean).map((p) => path.resolve(p) + path.sep);
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const PAGE = fs.readFileSync(path.join(__dirname, 'page-audit.js'), 'utf8');
const THEMES = (process.env.CONTRAST_THEMES || 'light,dark,system-light,system-dark').split(',');
const ACCENTS = (process.env.CONTRAST_ACCENTS || 'lime,mint,blue,amber').split(',');
const SHOT_ACCENT_VIEWS = (process.env.CONTRAST_SHOT_ACCENT_VIEWS || 'studio,worlds,discover,create-select,settings-appearance').split(',');
const VIEW_FILTER = process.env.CONTRAST_VIEWS ? process.env.CONTRAST_VIEWS.split(',') : null;

// Interactive selectors whose hover / focus / active / selected states are measured.
const STATEFUL = [
  '.button', '.rail-button', '.rail-link', '.icon-button', '.open-pill', '.filter-chip', '.menu button',
  '.settings-groups button', '.library-tabs button', '.source-option', '.template', '.quick-start button',
  '.link', 'a[href]', '.runtime-chip', '.row-select', 'input', 'select', 'textarea', '.catalog-grid article > button',
  '.library-grid button', '#view-shell button',
];

// Only the first window is the studio; sandbox-preview and player windows
// that open later are left alone.
let mainWindow = null;
app.on('browser-window-created', (_event, win) => {
  if (mainWindow) return;
  mainWindow = win;
  win.webContents.once('did-finish-load', () => main(win).catch((error) => { console.error('[contrast] failed', error); app.exit(1); }));
});

async function main(win) {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const js = (code) => win.webContents.executeJavaScript(code, true);
  const dbg = win.webContents.debugger;
  dbg.attach('1.3');
  await dbg.sendCommand('DOM.enable');
  await dbg.sendCommand('CSS.enable');

  const waitFor = async (label, expr, tries = 120) => {
    for (let i = 0; i < tries; i += 1) {
      if (await js(expr)) return true;
      await wait(150);
    }
    console.warn(`[contrast] timed out waiting for ${label}`);
    return false;
  };
  const inject = () => js(`(() => { if (!window.axe) { ${AXE}\n } if (!window.__contrastAudit) { ${PAGE}\n } return true; })()`);
  await js(`(() => { const s = document.createElement('style'); s.id = 'contrast-audit'; s.textContent = '*{transition:none!important;animation:none!important} html.cap-no-tour #tour{display:none!important}'; document.head.appendChild(s); document.documentElement.classList.add('cap-no-tour'); return true; })()`);
  await inject();

  await waitFor('runtime + registry', `(() => { const c = [...document.querySelectorAll('.status-chip')].map(e => e.dataset.state); return c.length >= 2 && c[0] !== 'checking' && c[1] !== 'checking'; })()`);
  await wait(1500);
  const snapshot = await js(`(() => { const s = window.GCStudio.snapshot(); return { project: (s.projects[0] || {}).configPath || '', instance: (s.instances[0] || {}).instance || '1' }; })()`);
  const templateId = await js(`(async () => { const r = await window.gameComposerDesktop.registryRequest('registry.catalog'); return ((r.data && r.data.entries) || []).find(e => e.kind === 'template')?.id || ''; })()`);

  const setTheme = async (theme, accent = 'lime') => {
    const [pref, os] = theme.startsWith('system') ? ['system', theme.split('-')[1]] : [theme, theme];
    nativeTheme.themeSource = os;
    await js(`(async () => { const s = await window.gameComposerDesktop.getSettings(); s.appearance = { ...s.appearance, theme: '${pref}', accent: '${accent}' }; s.language = 'en'; window.GCStudio.applyPreferences(s); return true; })()`);
    await wait(800);
  };
  const go = async (route) => { await js(`(() => { window.GCStudio.navigate(${JSON.stringify(route)}); document.querySelector('.workspace').scrollTop = 0; return true; })()`); await wait(600); };
  const click = (selector) => js(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`);
  const tour = (on) => js(`(() => { document.documentElement.classList.toggle('cap-no-tour', ${!on}); return true; })()`);
  const nextStage = () => js(`(() => { const b = [...document.querySelectorAll('.create-actions .button, .create-actions button')].pop(); if (!b) return false; b.click(); return true; })()`);
  const shellReady = `!document.querySelector('#view-shell [data-source="detecting"]') && !document.querySelector('.skeleton')`;

  // Each view: name, how to reach it, what proves it rendered, optional teardown.
  const VIEWS = [
    { name: 'studio', run: async () => { await go('project'); } },
    { name: 'studio-tour', run: async () => { await go('project'); await js('window.GCStudio.tour.restart ? (window.GCStudio.tour.restart(), true) : true'); await tour(true); }, after: () => tour(false) },
    { name: 'studio-tour-step3', run: async () => { await go('project'); await js('(() => { const t = window.GCStudio.tour; t.restart && t.restart(); t.next(); t.next(); return true; })()'); await tour(true); }, after: async () => { await tour(false); } },
    { name: 'studio-lower', run: async () => { await go('project'); await js(`document.querySelector('.workspace').scrollTop = 99999; true`); } },
    { name: 'studio-menu', run: async () => { await go('project'); await click('.recent-row .kebab .icon-button, .kebab > button'); await wait(200); } },
    { name: 'worlds', run: async () => { await go('sandboxes'); } },
    { name: 'worlds-menu', run: async () => { await go('sandboxes'); await click('.world-card .kebab > button, .card-actions .kebab > button'); await wait(200); } },
    { name: 'worlds-selected', run: async () => { await go('sandboxes'); await click('.svc .row-select'); await wait(400); } },
    { name: 'worlds-confirm', run: async () => { await go('sandboxes'); await click('.toolbar-danger .button:not(:disabled), .svc-actions .button.danger:not(:disabled)'); await wait(300); }, after: () => click('#worlds-confirm-cancel') },
    { name: 'discover', run: async () => { await go('registry'); await waitFor('catalog', shellReady); } },
    { name: 'discover-empty', run: async () => { await go('registry'); await waitFor('catalog', shellReady); await js(`(() => { const s = document.querySelector('input[type="search"]'); if (!s) return false; s.value = 'zzz-no-such-entry'; s.dispatchEvent(new Event('input')); return true; })()`); await wait(300); } },
    { name: 'discover-detail', skip: () => !templateId, run: async () => { await go(`registry/detail/${encodeURIComponent(templateId)}`); await waitFor('detail', shellReady); } },
    ...['consoles', 'games', 'controllers'].flatMap((route) => [
      { name: `library-${route}`, run: async () => { await go(route); await waitFor(route, shellReady); } },
      { name: `library-${route}-add`, run: async () => { await go(route); await waitFor(route, shellReady); await click('[data-action="add"]'); await wait(500); } },
    ]),
    { name: 'create-select', run: async () => { await go('wizard'); await wait(300); await js(`(() => { const i = document.querySelector('input[aria-label="Sandbox name"]'); if (i) { i.value = 'contrast-audit-draft'; i.dispatchEvent(new Event('input')); } return true; })()`); } },
    { name: 'create-configure', skip: () => !templateId, run: async () => { await go(`registry/detail/${encodeURIComponent(templateId)}`); await waitFor('detail', shellReady); await click('[data-action="use"]'); await wait(500); await js(`(() => { const i = document.querySelector('input[aria-label="Sandbox name"]'); if (i) { i.value = 'contrast-audit-draft'; i.dispatchEvent(new Event('input')); } return true; })()`); await nextStage(); await wait(700); } },
    { name: 'create-review', skip: () => !templateId, run: async () => { await nextStage(); await wait(700); } },
    // Only a project inside this run's throwaway folders may be opened: Kiri
    // lists every instance on the machine, including the owner's sandboxes.
    // The same split editor is measured in create-configure.
    { name: 'manifest-editor', skip: () => !snapshot.project || !OWNED_ROOTS.some((root) => snapshot.project.startsWith(root)), run: async () => { await go(`sandbox/${encodeURIComponent(snapshot.project)}#${snapshot.instance}`); await wait(800); } },
    ...['appearance', 'language', 'runtime', 'registry', 'library', 'sandboxes', 'controllers', 'menuBar', 'about'].map((group) => ({
      name: `settings-${group}`,
      run: async () => { await go(`settings/${group}`); await waitFor(`settings ${group}`, `(() => { const s = document.querySelector('#view-shell .settings-section'); return Boolean(s && s.getAttribute('aria-busy') !== 'true' && !document.querySelector('#view-shell [data-source="detecting"]')); })()`); await wait(200); },
    })),
    { name: 'settings-saved-notice', run: async () => { await go('settings/appearance'); await wait(300); await js(`(() => { const l = document.querySelector('#view-shell .status-line, [data-save-status]'); if (l) l.textContent = 'Settings saved.'; return Boolean(l); })()`); } },
  ].filter((v) => !VIEW_FILTER || VIEW_FILTER.some((f) => v.name.startsWith(f)));

  async function forceStates(states) {
    const { root } = await dbg.sendCommand('DOM.getDocument', { depth: -1 });
    const ids = new Set();
    for (const selector of STATEFUL) {
      try {
        const { nodeIds } = await dbg.sendCommand('DOM.querySelectorAll', { nodeId: root.nodeId, selector });
        nodeIds.forEach((id) => ids.add(id));
      } catch { /* selector not present */ }
    }
    for (const nodeId of ids) {
      try { await dbg.sendCommand('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: states }); } catch { /* detached */ }
    }
    return ids;
  }

  const report = { generatedAt: new Date().toISOString(), userData: USER_DATA, themes: {}, templateId, project: snapshot.project ? 'present' : 'none' };
  for (const combo of THEMES.flatMap((t) => ACCENTS.map((a) => [t, a]))) {
    const [baseTheme, accent] = combo;
    const theme = `${baseTheme}/${accent}`;
    await setTheme(baseTheme, accent);
    report.themes[theme] = {};
    for (const view of VIEWS) {
      if (view.skip && view.skip()) { report.themes[theme][view.name] = { skipped: true }; continue; }
      await view.run();
      await wait(400);
      await inject();
      const entry = await js('window.__contrastAudit.full()');
      entry.route = await js('window.GCStudio.route()');
      entry.heading = await js(`([...document.querySelectorAll('.view')].find(v => !v.hidden)?.querySelector('h1')?.innerText || '')`);
      entry.states = {};
      for (const [label, forced] of [['hover', ['hover']], ['focus-visible', ['focus', 'focus-visible']], ['active', ['active', 'hover']]]) {
        let ids = await forceStates(forced);
        await wait(80);
        const measure = async () => {
          const axe = await js(`window.__contrastAudit.axeRun({ include: ${JSON.stringify(STATEFUL.map((s) => [s]))} })`);
          const extra = label === 'focus-visible'
            ? await js(`window.__contrastAudit.focusRingChecks(${JSON.stringify(STATEFUL.join(', '))})`)
            : await js(`window.__contrastAudit.textChecks(${JSON.stringify(STATEFUL.join(', '))})`);
          return { axe: axe.violations, checks: extra.filter((c) => !c.pass && !c.disabled) };
        };
        let result = await measure();
        // A live re-render (status refresh) can replace forced nodes with
        // fresh ones that carry no forced state. Re-force once and re-measure
        // before recording a failure; a real failure survives the retry.
        if (result.axe.length || result.checks.length) {
          for (const nodeId of ids) { try { await dbg.sendCommand('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] }); } catch { /* detached */ } }
          ids = await forceStates(forced);
          await wait(120);
          result = { ...(await measure()), retried: true };
        }
        entry.states[label] = result;
        for (const nodeId of ids) { try { await dbg.sendCommand('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] }); } catch { /* detached */ } }
      }
      report.themes[theme][view.name] = entry;
      const fails = entry.axe.violations.length;
      console.log(`[contrast] ${theme} ${view.name}: axe ${fails} violations, ${entry.axe.incomplete.length} incomplete`);
      const shoot = (baseTheme === 'light' || baseTheme === 'dark') && (accent === 'lime' || SHOT_ACCENT_VIEWS.includes(view.name));
      if (shotDir && shoot) {
        const dir = accent === 'lime' ? path.join(shotDir, baseTheme) : path.join(shotDir, 'accents', `${accent}-${baseTheme}`);
        fs.mkdirSync(dir, { recursive: true });
        win.setContentSize(1278, 832); await wait(250); win.setContentSize(1280, 832); await wait(450);
        const image = await win.webContents.capturePage();
        fs.writeFileSync(path.join(dir, `${view.name}.jpg`), image.toJPEG(82));
      }
      if (view.after) await view.after();
    }
  }
  fs.mkdirSync(path.dirname(outJson), { recursive: true });
  fs.writeFileSync(outJson, JSON.stringify(report, null, 1));
  console.log('[contrast] wrote', outJson);
  app.exit(0);
}
