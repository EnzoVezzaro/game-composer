// V6 capture steps for desktop/scripts/capture.cjs — the voxel studio
// redesign that follows desktop/assets/brand/kitti_screen.png.
//
// Every frame is asserted against the visible view's h1, the active rail item
// and expected phrases before it is written, so a stale route cannot become
// evidence. Themes, locale and reduced motion are applied through the app's
// own GCStudio.applyPreferences with an in-memory settings copy (nothing is
// saved). The tour card is hidden by a harness-only style except on tour
// frames. Lifecycle up/stop/down stay blocked by qa-launch.cjs.
//
//   V6_SETS=light1280|dark1280|compact|reduced|es|main   npx electron scripts/capture.cjs docs/screenshots/redesign docs/screenshots/redesign/capture-v6-steps.cjs
//   V6_SETS=error GC_QA_NO_VENV=1 npx electron scripts/capture.cjs docs/screenshots/redesign docs/screenshots/redesign/capture-v6-steps.cjs
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;

module.exports = {
  async run({ shot, js, wait }) {
    const sets = String(process.env.V6_SETS || 'main').split(',');
    await js(`(() => {
      const style = document.createElement('style');
      style.id = 'capture-v6';
      style.textContent = '*{transition:none!important;animation:none!important} html.cap-no-tour #tour{display:none!important}';
      document.head.appendChild(style);
      document.documentElement.classList.add('cap-no-tour');
      return true;
    })()`);

    const state = () => js(`(() => {
      const views = [...document.querySelectorAll('.view')].filter(v => !v.hidden);
      return {
        heading: views[0]?.querySelector('h1')?.innerText || '',
        text: views.map(v => v.innerText || '').join('\\n'),
        active: document.querySelector('.rail-button[aria-current="page"]')?.innerText.trim() || '',
      };
    })()`);
    const waitFor = async (label, predicate) => {
      let last;
      for (let i = 0; i < 80; i += 1) {
        last = await predicate();
        if (last === true) return;
        await wait(150);
      }
      throw new Error(`timed out waiting for ${label}; state ${JSON.stringify(await state()).slice(0, 600)}`);
    };
    const confirm = (label, heading, active, ...phrases) => waitFor(label, async () => {
      const view = await state();
      return view.heading.toLowerCase().includes(heading.toLowerCase())
        && view.active.toLowerCase().includes(active.toLowerCase())
        && phrases.every((phrase) => view.text.toLowerCase().includes(phrase.toLowerCase()));
    });
    const prefs = (patch) => js(`(async () => {
      const s = await window.gameComposerDesktop.getSettings();
      const p = ${JSON.stringify(patch)};
      s.appearance = { ...s.appearance, theme: p.theme || 'light', reducedMotion: Boolean(p.reducedMotion) };
      s.language = p.locale || 'en';
      window.GCStudio.applyPreferences(s);
      return true;
    })()`);
    const go = (route) => js(`(() => { window.GCStudio.navigate(${JSON.stringify(route)}); document.querySelector('.workspace').scrollTop = 0; return true; })()`);
    const tourShown = (on) => js(`(() => { document.documentElement.classList.toggle('cap-no-tour', ${!on}); return true; })()`);
    const click = (selector) => js(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`);
    const snap = async (dir, name, width, height) => {
      fs.mkdirSync(path.join(ROOT, dir), { recursive: true });
      await wait(700);
      // capturePage can hand back the previously presented frame right after a
      // route change in a hidden window; the first capture forces a repaint, the
      // second one (at the target size) is the evidence.
      // A hidden window repaints on resize, so nudge the size first.
      await shot(path.join(dir, name), width - 2, height);
      await wait(300);
      await shot(path.join(dir, name), width, height);
    };

    const errorRun = sets.includes('error');
    let projectPath = '';
    let instance = '1';
    let templateId = '';
    if (errorRun) {
      await waitFor('runtime result', async () => js(`document.getElementById('runtime-chip').dataset.state !== 'checking'`));
      await wait(1500);
    } else {
      // Wait for the real runtime check, Kiri restore and registry read.
      await waitFor('runtime + registry', async () => js(`(() => {
        const chips = [...document.querySelectorAll('.status-chip')].map(e => e.dataset.state);
        return chips.length === 3 && chips[0] !== 'checking' && chips[1] !== 'checking';
      })()`));
      await wait(1500);

      projectPath = await js(`(window.GCStudio.snapshot().projects[0] || {}).configPath || ''`);
      instance = await js(`(window.GCStudio.snapshot().instances.find(i => i.status === 'running') || window.GCStudio.snapshot().instances[0] || {}).instance || '1'`);
      templateId = await js(`(async () => {
        const r = await window.gameComposerDesktop.registryRequest('registry.catalog');
        return ((r.data && r.data.entries) || []).find(e => e.kind === 'template')?.id || '';
      })()`);
    }

    async function core(dir, theme, width, height, opts = {}) {
      await prefs({ theme, locale: opts.locale, reducedMotion: opts.reducedMotion });
      const L = opts.locale === 'es';
      await go('project');
      await confirm(`${dir} studio`, L ? 'Inicio del estudio' : 'Studio home', L ? 'Estudio' : 'Studio', L ? 'Inicio rápido' : 'Quick start');
      await tourShown(true);
      await snap(dir, '01-studio-home', width, height);
      await tourShown(false);
      if (opts.short === 'studio') return;
      await go('sandboxes');
      await confirm(`${dir} worlds`, L ? 'Sandboxes y mundos' : 'Sandboxes', L ? 'Mundos' : 'Worlds');
      await snap(dir, '02-worlds', width, height);
      await go('registry');
      await confirm(`${dir} discover`, L ? 'Descubrir' : 'Discover', L ? 'Descubrir' : 'Discover');
      await snap(dir, '03-discover', width, height);
      if (opts.short) return;
      if (templateId) {
        await go(`registry/detail/${encodeURIComponent(templateId)}`);
        await confirm(`${dir} detail`, '', 'Discover', 'read-only');
        await snap(dir, '04-discover-detail', width, height);
      }
      for (const [index, route] of [['05', 'consoles'], ['06', 'games'], ['07', 'controllers']]) {
        await go(route);
        await confirm(`${dir} ${route}`, 'Local library', 'Library');
        await snap(dir, `${index}-library-${route}`, width, height);
      }
      if (templateId) {
        await go(`registry/detail/${encodeURIComponent(templateId)}`);
        await confirm(`${dir} detail for create`, '', 'Discover', 'read-only');
        await click('[data-action="use"]');
        await confirm(`${dir} create select`, 'Create a sandbox', '', 'Choose a source');
        await js(`(() => { const i = document.querySelector('input[aria-label="Sandbox name"]'); i.value = 'v6-capture-draft'; i.dispatchEvent(new Event('input')); return true; })()`);
        await snap(dir, '08-create-select', width, height);
        await js(`(() => { [...document.querySelectorAll('.create-actions .button')].pop().click(); return true; })()`);
        await confirm(`${dir} create configure`, 'Create a sandbox', '', 'Configure the manifest');
        await snap(dir, '09-create-configure', width, height);
        await js(`(() => { [...document.querySelectorAll('.create-actions .button')].pop().click(); return true; })()`);
        await confirm(`${dir} create review`, 'Create a sandbox', '', 'Create writes the project');
        await snap(dir, '10-create-review', width, height);
      }
      if (projectPath) {
        await go(`sandbox/${encodeURIComponent(projectPath)}#${instance}`);
        await confirm(`${dir} editor`, 'Manifest editor', '');
        await snap(dir, '11-manifest-editor', width, height);
      }
      await go('settings/appearance');
      await confirm(`${dir} settings`, 'Settings', 'Settings', 'Color theme');
      await snap(dir, '12-settings-appearance', width, height);
      await go('settings/about');
      await confirm(`${dir} about`, 'Settings', 'Settings', 'Show the tour again');
      await snap(dir, '13-settings-about', width, height);
      await go('registry');
      await confirm(`${dir} discover again`, 'Discover', 'Discover');
      await js(`(() => { const s = document.querySelector('input[type="search"]'); s.value = 'zzz-no-such-entry'; s.dispatchEvent(new Event('input')); return true; })()`);
      await snap(dir, '14-discover-empty-filter', width, height);
      // Tour step 3 points at Discover in the rail.
      await go('project');
      await confirm(`${dir} studio tour`, 'Studio home', 'Studio');
      await js(`(() => { const t = window.GCStudio.tour; t.next(); t.next(); return t.state.index; })()`);
      await tourShown(true);
      await snap(dir, '15-tour-step-3', width, height);
      await js(`(() => { const t = window.GCStudio.tour; t.back(); t.back(); return t.state.index; })()`);
      await tourShown(false);
      await js(`(() => { document.querySelector('.workspace').scrollTop = 99999; return true; })()`);
      await snap(dir, '16-studio-lower', width, height);
    }

    const plan = {
      light1280: () => core('v6-light-1280', 'light', 1280, 832),
      dark1280: () => core('v6-dark-1280', 'dark', 1280, 832),
      compact: async () => { await core('v6-light-1024', 'light', 1024, 720, { short: true }); await core('v6-dark-1024', 'dark', 1024, 720, { short: true }); },
      reduced: () => core('v6-reduced-motion', 'light', 1280, 832, { reducedMotion: true, short: true }),
      es: () => core('v6-es-1280', 'light', 1280, 832, { locale: 'es', short: true }),
      // Worlds only, all four grade/width combinations (stage legend check).
      worlds: async () => {
        for (const [theme, width, height] of [['light', 1280, 832], ['dark', 1280, 832], ['light', 1024, 720], ['dark', 1024, 720]]) {
          await prefs({ theme });
          await go('sandboxes');
          await confirm(`worlds ${theme} ${width}`, 'Sandboxes', 'Worlds', 'total');
          await snap(`v6-${theme}-${width}`, '02-worlds', width, height);
        }
      },
    };
    for (const name of Object.keys(plan)) if (sets.includes(name) || (sets.includes('main') && name !== 'worlds')) await plan[name]();
    if (sets.includes('error')) {
      await prefs({ theme: 'light' });
      await go('project');
      await confirm('error studio', 'Studio home', 'Studio');
      await waitFor('runtime banner', async () => js(`!document.getElementById('runtime-banner').hidden`));
      await snap('v6-error', '01-runtime-missing', 1280, 832);
      await prefs({ theme: 'dark' });
      await snap('v6-error', '02-runtime-missing-dark', 1280, 832);
      await prefs({ theme: 'light' });
      await go('sandboxes');
      await confirm('error worlds', 'Sandboxes', 'Worlds');
      await snap('v6-error', '03-worlds-no-runtime', 1280, 832);
    }
  },
};
