// Settings-fix capture steps for desktop/scripts/capture.cjs.
//
// Runs the real app (qa-launch.cjs: up/stop/down blocked) against a throwaway
// userData folder, so the owner's settings.json and running app are never
// touched. Theme is switched with a real save into that throwaway folder.
// Every frame waits until detection finished (section aria-busy="false") and
// asserts the section heading before it is written. Re-detect is clicked for
// real and the top-bar chip text before/after is recorded in redetect.json.
//
//   npx electron scripts/capture.cjs docs/screenshots/settings-fix docs/screenshots/settings-fix/capture-settings-steps.cjs
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { app } = require('electron');

const USER_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-settings-fix-qa-'));
app.setPath('userData', USER_DATA);
const OUT = __dirname;
const GROUPS = ['appearance', 'language', 'runtime', 'registry', 'library', 'sandboxes', 'controllers', 'menuBar', 'about'];
const HEIGHTS = { runtime: 1240, registry: 980, about: 1240 };

module.exports = {
  async run({ shot, js, wait, win }) {
    await js(`(() => { const s = document.createElement('style'); s.textContent = '*{transition:none!important;animation:none!important} #tour{display:none!important}'; document.head.appendChild(s); return true; })()`);
    const waitFor = async (label, expr) => {
      for (let i = 0; i < 120; i += 1) {
        if (await js(expr)) return;
        await wait(150);
      }
      throw new Error(`timed out waiting for ${label}: ${await js('document.querySelector("#view-shell")?.innerText.slice(0, 400) || ""')}`);
    };
    const chips = () => js(`({
      runtime: document.getElementById('runtime-chip-text')?.innerText || '',
      kiri: document.getElementById('hud-kiri-text')?.innerText || '',
    })`);
    const setTheme = async (theme) => {
      await js(`(async () => {
        const api = window.gameComposerDesktop;
        const current = await api.getSettings();
        const next = { ...current, appearance: { ...current.appearance, theme: '${theme}' } };
        await api.saveSettings(next);
        window.GCStudio.applyPreferences(next);
        return true;
      })()`);
    };
    const open = async (group) => {
      await js(`window.GCStudio.navigate('settings/${group}'); true`);
      await waitFor(`settings/${group}`, `(() => {
        const section = document.querySelector('#view-shell .settings-section');
        return Boolean(section && section.getAttribute('aria-busy') === 'false'
          && document.querySelector('.settings-groups [aria-current="page"]')?.dataset.group === '${group}'
          && !document.querySelector('#view-shell [data-source="detecting"]'));
      })()`);
      await wait(300);
    };

    // Let the startup runtime check and Kiri listing settle (top-bar chips).
    await waitFor('runtime chip', `!/Checking/.test(document.getElementById('runtime-chip-text')?.innerText || 'Checking')`);
    await wait(1500);

    const report = { userData: USER_DATA, sections: {} };
    for (const theme of ['light', 'dark']) {
      await setTheme(theme);
      for (const group of GROUPS) {
        await open(group);
        report.sections[`${theme}-${group}`] = await js(`[...document.querySelectorAll('#view-shell .settings-row')].map(r => r.innerText.replace(/\\s+/g, ' ').trim())`);
        await shot(`settings-${theme}-${group}`, 1280, HEIGHTS[group] || 800);
        if (HEIGHTS[group]) {
          // The window cannot outgrow the screen: also capture the lower half.
          await js(`document.querySelector('#view-shell .settings-actions').scrollIntoView({ block: 'end' }); true`);
          await shot(`settings-${theme}-${group}-lower`, 1280, HEIGHTS[group]);
        }
      }
      // Top bar without the cat mark (owner request).
      await open('runtime');
      win.setContentSize(1280, 800);
      await wait(400);
      const image = await win.webContents.capturePage({ x: 0, y: 0, width: 1280, height: 96 });
      fs.writeFileSync(path.join(OUT, `topbar-${theme}.png`), image.toPNG());
      report[`topbar-${theme}`] = await js(`({ text: document.querySelector('.topbar')?.innerText.replace(/\\s+/g, ' ').trim(), crumbMark: Boolean(document.querySelector('.crumb-mark, img[src*="kitty-head"]')) })`);
    }

    // Re-detect, for real: Kiri, then Python. Record the chips around it.
    await setTheme('light');
    await open('runtime');
    const redetect = {};
    for (const action of ['redetect-kiri', 'redetect-python']) {
      const before = await chips();
      const label = await js(`document.querySelector('[data-action="${action}"]').getAttribute('aria-label')`);
      await js(`document.querySelector('[data-save-status]').textContent = ''; true`);
      const started = Date.now();
      await js(`document.querySelector('[data-action="${action}"]').click(); true`);
      await waitFor(`${action} done`, `(document.querySelector('[data-save-status]')?.innerText || '') === 'Detection finished.'`);
      redetect[action] = {
        label, ms: Date.now() - started, before, after: await chips(),
        status: await js(`document.querySelector('[data-save-status]').innerText`),
        focused: await js(`document.activeElement?.dataset?.action || ''`),
        fields: await js(`[...document.querySelectorAll('#view-shell .settings-row')].slice(0, 4).map(r => r.innerText.replace(/\\s+/g, ' ').trim())`),
      };
    }
    await shot('settings-light-runtime-after-redetect', 1280, HEIGHTS.runtime);
    report.redetect = redetect;
    fs.writeFileSync(path.join(OUT, 'capture-report.json'), `${JSON.stringify(report, null, 2)}\n`);
    fs.rmSync(USER_DATA, { recursive: true, force: true });
  },
};
