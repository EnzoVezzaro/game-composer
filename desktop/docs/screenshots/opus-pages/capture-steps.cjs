// opus-pages (item 191) capture steps for desktop/scripts/capture.cjs.
//
// Walks the real Electron app (renderer + preload + Python bridge) and writes
// one PNG per changed view, light and dark. Every frame is asserted against the
// visible heading, the active rail item and expected phrases before capture, so
// a stale route can never become evidence. Themes/locale are applied through
// GCStudio.applyPreferences with an in-memory settings copy; nothing is saved.
// Lifecycle up/stop/down stay blocked by qa-launch.cjs.
//
//   DESIGN_SET=light1280,dark1280,compact,reduced,es \
//     npx electron scripts/capture.cjs docs/screenshots/opus-pages/after \
//     docs/screenshots/opus-pages/after/capture-steps.cjs
const fs = require('node:fs');
const path = require('node:path');

// Sponsor-link evidence without launching a browser: record what the main
// process hands to shell.openExternal. Patched before qa-launch boots app.cjs.
const electronShell = require('electron').shell;
const openedExternally = [];
electronShell.openExternal = async (url) => { openedExternally.push(url); };

const ROOT = path.join(__dirname, process.env.OPUS_PHASE || 'after');

module.exports = {
  async run({ shot, js, wait }) {
    const sets = String(process.env.DESIGN_SET || 'main').split(',');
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
    const tourShown = (on) => js(`(() => { const card = document.getElementById('tour'); card.hidden = ${!on}; return true; })()`);
    const click = (selector) => js(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`);
    const snap = async (dir, name, width, height) => {
      fs.mkdirSync(path.join(ROOT, dir), { recursive: true });
      // A hidden window repaints on resize; nudge the size, then capture at target.
      await shot(path.join(dir, name), width - 2, height);
      await wait(280);
      await shot(path.join(dir, name), width, height);
      console.log('captured', path.join(dir, name));
    };

    // Real state from the bridge, never invented for the screenshots.
    await waitFor('runtime + registry', async () => js(`(() => {
      const chips = [...document.querySelectorAll('.status-chip')].map(e => e.dataset.state);
      return chips.length === 3 && chips[0] !== 'checking' && chips[1] !== 'checking';
    })()`));
    await wait(1200);
    const projectPath = await js(`(window.GCStudio.snapshot().projects[0] || {}).configPath || ''`);
    const instance = await js(`(window.GCStudio.snapshot().instances.find(i => i.status === 'running') || window.GCStudio.snapshot().instances[0] || {}).instance || '1'`);
    const templateId = await js(`(async () => {
      const r = await window.gameComposerDesktop.registryRequest('registry.catalog');
      return ((r.data && r.data.entries) || []).find(e => e.kind === 'template')?.id || '';
    })()`);

    // No-feature-removed checklist: every control the owner listed must still
    // be in the live DOM before any screenshot is accepted.
    const checklist = await js(`(() => {
      const ids = ['open-file','quick-create','quick-discover','quick-worlds','studio-readiness','template-list',
        'view-sandboxes','up-all','stop-all','down-all','refresh-status','sandbox-rows','edit-manifest',
        'tour','tour-skip','tour-next','runtime-chip','nav-project','nav-sandboxes'];
      const missing = ids.filter(id => !document.getElementById(id));
      const rail = [...document.querySelectorAll('.rail-button')].map(b => (b.innerText || '').trim());
      return { missing, rail, player: /Hide controls/.test(document.documentElement.innerHTML) };
    })()`);
    if (checklist.missing.length) throw new Error(`feature checklist missing: ${checklist.missing.join(', ')}`);
    console.log('feature checklist', JSON.stringify(checklist));

    // Rail sponsor links: real anchors, clicked in the renderer; the main
    // process must forward exactly these URLs and keep the app on its route.
    const before = await js(`window.GCStudio.snapshot ? location.href : location.href`);
    const hrefs = await js(`(() => ['rail-kofi', 'rail-sponsor'].map((id) => { const a = document.getElementById(id); a.click(); return { id, href: a.href, rel: a.rel, target: a.target, label: a.getAttribute('aria-label') }; }))()`);
    await wait(600);
    const after = await js(`location.href`);
    const want = ['https://ko-fi.com/enzojuniorvezzaro', 'https://github.com/sponsors/EnzoVezzaro'];
    if (JSON.stringify(openedExternally) !== JSON.stringify(want) || before !== after) {
      throw new Error(`sponsor links failed: ${JSON.stringify({ openedExternally, hrefs, before, after })}`);
    }
    console.log('sponsor links', JSON.stringify({ hrefs, openedExternally, stayedOn: after }));

    async function core(dir, theme, width, height, opts = {}) {
      await prefs({ theme, locale: opts.locale, reducedMotion: opts.reducedMotion });
      const L = opts.locale === 'es';
      await go('project');
      await confirm(`${dir} studio`, L ? 'Inicio del estudio' : 'Studio home', L ? 'Estudio' : 'Studio', L ? 'Inicio rápido' : 'Quick start');
      await tourShown(false);
      await snap(dir, '01-studio-home', width, height);
      if (opts.short === 'studio') return;

      await go('sandboxes');
      await confirm(`${dir} worlds`, L ? 'Sandboxes y mundos' : 'Sandboxes', L ? 'Mundos' : 'Worlds');
      if (!L) {
        const worldsActions = await js(`(() => {
          const view = document.getElementById('view-sandboxes');
          const text = view.textContent || '';
          const want = ['Up all', 'Stop all', 'Down all', 'New instance', 'Open player', 'Logs', 'Phone controller', 'Edit manifest'];
          return want.filter((label) => !text.includes(label));
        })()`);
        if (worldsActions.length) throw new Error(`worlds actions missing: ${worldsActions.join(', ')}`);
      }
      await snap(dir, '02-worlds', width, height);
      if (!L) {
        const opened = await js(`(() => {
          document.querySelector('.workspace').scrollTop = 140;
          const menu = [...document.querySelectorAll('.menu')].find(m => m.textContent.includes('Phone controller'));
          if (!menu) return false;
          menu.closest('.kebab').querySelector('button').click();
          return true;
        })()`);
        if (!opened) throw new Error('phone controller action is not reachable from a running row');
        await snap(dir, '02b-worlds-phone-menu', width, height);
      }

      await go('registry');
      await confirm(`${dir} discover`, L ? 'Descubrir' : 'Discover', L ? 'Descubrir' : 'Discover');
      await snap(dir, '03-discover', width, height);
      if (opts.short) return;

      if (templateId) {
        await go(`registry/detail/${encodeURIComponent(templateId)}`);
        await confirm(`${dir} detail`, '', L ? 'Descubrir' : 'Discover', 'read-only');
        await snap(dir, '04-discover-detail', width, height);
      }
      for (const [index, route] of [['05', 'consoles'], ['06', 'games'], ['07', 'controllers']]) {
        await go(route);
        await confirm(`${dir} ${route}`, 'Local library', 'Library');
        await snap(dir, `${index}-library-${route}`, width, height);
      }

      if (templateId) {
        await go(`registry/detail/${encodeURIComponent(templateId)}`);
        await confirm(`${dir} detail for create`, '', L ? 'Descubrir' : 'Discover', 'read-only');
        await click('[data-action="use"]');
        await confirm(`${dir} create select`, 'Create a sandbox', '', 'Choose a source');
        await js(`(() => { const i = document.querySelector('input[aria-label="Sandbox name"]'); i.value = 'opus-pages-draft'; i.dispatchEvent(new Event('input')); return true; })()`);
        await snap(dir, '08-create-select', width, height);
        await js(`(() => { [...document.querySelectorAll('.create-actions .button')].pop().click(); return true; })()`);
        await confirm(`${dir} create configure`, 'Create a sandbox', '', 'Configure the manifest');
        await snap(dir, '09-create-configure', width, height);
        await js(`(() => { [...document.querySelectorAll('.create-actions .button')].pop().click(); return true; })()`);
        await confirm(`${dir} create review`, 'Create a sandbox', '', 'Create writes the project');
        await snap(dir, '10-create-review', width, height);
        await go(`registry/detail/${encodeURIComponent(templateId)}`);
        await confirm(`${dir} detail for sources`, '', L ? 'Descubrir' : 'Discover', 'read-only');
        await click('[data-action="use"]');
        await confirm(`${dir} create sources`, 'Create a sandbox', '', 'Choose a source');
        await click('.source-option[data-source="url"]');
        await wait(300);
        await snap(dir, '08b-create-url-n64', width, height);
        await click('.source-option[data-source="library"]');
        await wait(300);
        await snap(dir, '08c-create-library-source', width, height);
      }

      if (projectPath) {
        await go(`sandbox/${encodeURIComponent(projectPath)}#${instance}`);
        await confirm(`${dir} editor`, 'Manifest editor', '');
        await snap(dir, '11-manifest-editor', width, height);
      }

      const expectedGroups = ['appearance', 'language', 'runtime', 'registry', 'library', 'sandboxes', 'controllers', 'menuBar', 'about'];
      await go('settings/appearance');
      await confirm(`${dir} settings`, 'Settings', 'Settings');
      const settingsGroups = await js(`(() => [...document.querySelectorAll('.settings-groups [data-group]')].map(b => b.dataset.group))()`);
      for (const group of expectedGroups) if (!settingsGroups.includes(group)) throw new Error(`settings group missing: ${group}`);
      let n = 0;
      for (const group of expectedGroups) {
        n += 1;
        await go(`settings/${group}`);
        await waitFor(`${dir} settings ${group}`, async () => js(`document.querySelector('.settings-section')?.dataset.group === ${JSON.stringify(group)}`));
        await snap(dir, `12-settings-${String(n).padStart(2, '0')}-${group}`, width, height);
      }

      await go('registry');
      await confirm(`${dir} discover again`, L ? 'Descubrir' : 'Discover', L ? 'Descubrir' : 'Discover');
      await js(`(() => { const s = document.querySelector('input[type="search"]'); s.value = 'zzz-no-such-entry'; s.dispatchEvent(new Event('input')); return true; })()`);
      await snap(dir, '15-discover-empty-filter', width, height);
      await js(`(() => { const s = document.querySelector('input[type="search"]'); s.value = ''; s.dispatchEvent(new Event('input')); const sel = document.querySelector('.filter-row select'); const opt = [...sel.options].find(o => /console/i.test(o.value + o.text)); if (opt) { sel.value = opt.value; sel.dispatchEvent(new Event('change')); } return Boolean(opt); })()`);
      await wait(300);
      await snap(dir, '15b-discover-filter-consoles', width, height);

      await go('project');
      await confirm(`${dir} studio tour`, L ? 'Inicio del estudio' : 'Studio home', L ? 'Estudio' : 'Studio');
      await tourShown(true);
      await snap(dir, '16a-tour-step-1', width, height);
      await js(`(() => { const t = window.GCStudio.tour; t.next(); t.next(); return t.state.index; })()`);
      await tourShown(true);
      await snap(dir, '16-tour-step-3', width, height);
      await js(`(() => { const t = window.GCStudio.tour; t.back(); t.back(); return t.state.index; })()`);
      await tourShown(false);
      await js(`(() => { document.querySelector('.workspace').scrollTop = 99999; return true; })()`);
      await snap(dir, '17-studio-lower', width, height);
    }

    const plan = {
      light1280: () => core('light-1280', 'light', 1280, 832),
      dark1280: () => core('dark-1280', 'dark', 1280, 832),
      compact: async () => {
        await core('light-1024', 'light', 1024, 720);
        await core('dark-1024', 'dark', 1024, 720, { short: true });
      },
      reduced: () => core('reduced-motion', 'light', 1280, 832, { reducedMotion: true, short: true }),
      es: () => core('es-1280', 'light', 1280, 832, { locale: 'es', short: true }),
    };
    for (const name of Object.keys(plan)) if (sets.includes(name) || (sets.includes('main') && name !== 'compact' && name !== 'reduced' && name !== 'es')) await plan[name]();
  },
};
