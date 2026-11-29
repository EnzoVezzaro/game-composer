// Settings > Controllers & input capture steps for desktop/scripts/capture.cjs.
//
// Real app via qa-launch.cjs (up/stop/down blocked) against a throwaway
// userData folder AND a throwaway Library data folder, so the owner's
// settings.json, Library and running app are never touched.
//
//   npx electron scripts/capture.cjs docs/screenshots/settings-input docs/screenshots/settings-input/capture-steps.cjs
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { app } = require('electron');

const USER_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-settings-input-qa-'));
const LIBRARY = path.join(USER_DATA, 'library-data');
fs.mkdirSync(LIBRARY, { recursive: true });
fs.writeFileSync(path.join(USER_DATA, 'settings.json'), JSON.stringify({ version: 1, appearance: { theme: 'light' }, library: { dataFolder: LIBRARY } }));
app.setPath('userData', USER_DATA);
const OUT = __dirname;
let started = false;

module.exports = {
  async run({ shot, js, wait, win }) {
    // capture.cjs runs these steps for every window it sees; only drive the main
    // app window once (hidden preview windows never resolve here).
    if (started || !/index\.html/.test(win.webContents.getURL())) return new Promise(() => {});
    started = true;
    await js(`(() => { const s = document.createElement('style'); s.textContent = '*{transition:none!important;animation:none!important} #tour{display:none!important}'; document.head.appendChild(s); return true; })()`);
    const waitFor = async (label, expr) => {
      for (let i = 0; i < 160; i += 1) { if (await js(expr)) return; await wait(150); }
      throw new Error(`timed out waiting for ${label}: ${await js('document.querySelector("#view-shell")?.innerText.slice(0, 400) || ""')}`);
    };
    const api = (code) => js(`(async () => { const api = window.gameComposerDesktop; ${code} })()`);
    const setTheme = (theme) => api(`const s = await api.getSettings(); const n = { ...s, appearance: { ...s.appearance, theme: '${theme}' } }; await api.saveSettings(n); window.GCStudio.applyPreferences(n); return true;`);
    const openSettings = async (group) => {
      await js(`window.GCStudio.navigate('settings/${group}'); true`);
      await waitFor(`settings/${group}`, `(() => { const s = document.querySelector('#view-shell .settings-section'); return Boolean(s && s.getAttribute('aria-busy') === 'false' && s.dataset.group === '${group}' && !document.querySelector('#view-shell [data-source="detecting"]') && ('${group}' !== 'controllers' || document.querySelector('[data-setting="controllers.defaults.gb"]'))); })()`);
      await wait(400);
    };
    await waitFor('runtime chip', `!/Checking/.test(document.getElementById('runtime-chip-text')?.innerText || 'Checking')`);
    await wait(1200);

    // Throwaway Library: one saved controller profile and one saved Game Boy game.
    const report = { userData: USER_DATA, library: LIBRARY };
    report.addController = await api(`const r = await api.registryRequest('library.addController', { baseId: 'gb-pad', name: 'Couch Game Boy pad' }); return r?.id || r;`);
    report.addGame = await api(`const r = await api.registryRequest('library.add', { kind: 'game', id: 'db-flooder' }); return r?.id || r;`);

    // Pick a registry pad that is NOT the suggestion (the Library pad is) as the Game Boy default through the real select (saved via settings:save).
    await openSettings('controllers');
    await js(`(() => { const s = document.querySelector('[name="controllers.defaults.gb"]'); s.value = ${JSON.stringify('PLACEHOLDER')}.replace('PLACEHOLDER', [...s.options].find(o => /Xbox/.test(o.text)).value); s.dispatchEvent(new Event('change', { bubbles: true })); return s.value; })()`);
    await waitFor('saved', `/Saved|Guardado/.test(document.querySelector('[data-save-status]')?.innerText || '') || document.querySelector('[data-setting="controllers.defaults.gb"] [data-source="override"]')`);
    report.savedDefaults = await api(`return (await api.getSettings()).controllers;`);

    for (const theme of ['light', 'dark']) {
      await setTheme(theme);
      await openSettings('controllers');
      report[`${theme}-rows`] = await js(`[...document.querySelectorAll('#view-shell .input-platform')].map(r => r.innerText.replace(/\\s+/g, ' ').trim())`);
      await shot(`input-${theme}-defaults`, 1280, 1100);
      // Test input: pick Game Boy, press X on the keyboard (a real keydown on the document).
      await js(`(() => { const s = document.querySelector('[data-input-test-platform]'); s.value = 'gb'; s.dispatchEvent(new Event('change')); document.querySelector('[data-input-test]').scrollIntoView({ block: 'start' }); document.activeElement?.blur?.(); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', code: 'KeyX', bubbles: true })); return true; })()`);
      await wait(300);
      report[`${theme}-test`] = await js(`({ last: document.querySelector('[data-input-last]').innerText, pressed: [...document.querySelectorAll('[data-input-map] tr.is-pressed')].map(r => r.innerText.replace(/\\s+/g, ' ')), pads: document.querySelector('[data-input-gamepads]').innerText })`);
      await shot(`input-${theme}-test-keypress`, 1280, 900);
      await openSettings('about');
      await js(`document.querySelector('[data-repo-links]').scrollIntoView({ block: 'center' }); true`);
      report[`${theme}-links`] = await js(`[...document.querySelectorAll('a[data-external-link]')].map(a => a.href + ' ' + a.innerText)`);
      await shot(`about-${theme}-repo-links`, 1280, 900);

      // Create > From your Library: picking the saved Game Boy game preselects the Settings default.
      await js(`window.GCStudio.navigate('wizard'); true`);
      await waitFor('create', `Boolean(document.querySelector('[data-source="library"].source-option, .source-option[data-source="library"]'))`);
      await js(`document.querySelector('.source-option[data-source="library"]').click(); true`);
      await waitFor('library set', `Boolean(document.querySelector('.library-set select'))`);
      await js(`(() => { const s = document.querySelector('.library-set select'); s.value = [...s.options].find(o => o.value && o.value !== '').value; s.dispatchEvent(new Event('change')); return s.value; })()`);
      await waitFor('controller preselected', `(() => { const sel = document.querySelectorAll('.library-set select'); return sel.length >= 3 && sel[2].value; })()`);
      await wait(2000); // the manifest preview recomposes and re-renders the form
      await js(`document.querySelectorAll('.library-set select')[2].scrollIntoView({ block: 'center' }); true`);
      await wait(400);
      report[`${theme}-create`] = await js(`[...document.querySelectorAll('.library-set select')].map(s => s.getAttribute('aria-label') + ' = ' + s.value + ' (' + (s.selectedOptions[0]?.text || '') + ')')`);
      await shot(`create-${theme}-preselected`, 1280, 900);
      report[`${theme}-create-visible`] = await js(`(() => { const r = document.querySelectorAll('.library-set select')[2].getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })()`);
    }
    fs.writeFileSync(path.join(OUT, 'capture-report.json'), JSON.stringify(report, null, 2));
    fs.rmSync(USER_DATA, { recursive: true, force: true });
  },
};
