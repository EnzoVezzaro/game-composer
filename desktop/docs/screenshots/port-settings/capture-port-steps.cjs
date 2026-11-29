// Real-app verification for the Settings port (accent picker + nav subtitles).
// Run from desktop/ with a throwaway profile so the owner's settings.json is
// never touched:
//   GC_QA_USER_DATA=/tmp/gc-port-qa npx electron scripts/capture.cjs \
//     docs/screenshots/port-settings docs/screenshots/port-settings/capture-port-steps.cjs
//
// Every accent is selected with a real click on its radio, then the persisted
// value, the resolved CSS custom properties and the visible selected card are
// read back from the live renderer before a screenshot is written.
const fs = require('node:fs');
const path = require('node:path');

const OUT = __dirname;
const ACCENTS = ['lime', 'mint', 'blue', 'amber'];

module.exports = {
  async run({ shot, js, wait, win }) {
    await js(`(() => {
      const style = document.createElement('style');
      style.textContent = '*{transition:none!important;animation:none!important} #tour{display:none!important}';
      document.head.appendChild(style);
      return true;
    })()`);

    const waitFor = async (label, expr) => {
      for (let i = 0; i < 120; i += 1) {
        if (await js(expr)) return;
        await wait(150);
      }
      throw new Error(`timed out waiting for ${label}: ${await js('document.querySelector("#view-shell")?.innerText.slice(0, 400) || ""')}`);
    };
    const setTheme = async (theme) => {
      await js(`(async () => {
        const api = window.gameComposerDesktop;
        const current = await api.getSettings();
        const next = { ...current, appearance: { ...current.appearance, theme: '${theme}' } };
        await api.saveSettings(next);
        window.GCStudio.applyPreferences(next);
        return true;
      })()`);
      await waitFor(`theme ${theme}`, `document.documentElement.dataset.theme === '${theme}'`);
    };
    const open = async (group) => {
      await js(`window.GCStudio.navigate('settings/${group}'); true`);
      await waitFor(`settings/${group}`, `(() => {
        const section = document.querySelector('#view-shell .settings-section');
        return Boolean(section && section.getAttribute('aria-busy') === 'false'
          && document.querySelector('.settings-groups [aria-current="page"]')?.dataset.group === '${group}'
          && !document.querySelector('#view-shell [data-source="detecting"]'));
      })()`);
      await wait(250);
    };
    const navState = () => js(`(() => {
      const smalls = [...document.querySelectorAll('.settings-groups .settings-nav-copy small')];
      const active = document.querySelector('.settings-groups button[aria-current="page"]');
      return {
        locale: document.documentElement.lang,
        groupCount: document.querySelectorAll('.settings-groups button[data-group]').length,
        groupHeadings: [...document.querySelectorAll('.settings-nav-group > p')].map(n => n.textContent.trim()),
        subtitles: smalls.map(n => ({ text: n.textContent.trim(), visible: n.getClientRects().length > 0, color: getComputedStyle(n).color })),
        active: active?.dataset.group || '',
        activeMark: getComputedStyle(active.querySelector('.settings-nav-mark')).backgroundColor,
      };
    })()`);
    const accentState = () => js(`(() => {
      const root = getComputedStyle(document.documentElement);
      const selected = document.querySelector('[data-setting="appearance.accent"] .settings-choice[data-selected="true"] input');
      const card = selected?.closest('.settings-choice');
      return {
        dataAccent: document.documentElement.dataset.accent,
        selected: selected?.value || '',
        lime: root.getPropertyValue('--lime').trim(),
        focus: root.getPropertyValue('--focus').trim(),
        limeSoft: root.getPropertyValue('--lime-soft').trim(),
        cardBorder: card ? getComputedStyle(card).borderColor : '',
        markBackground: getComputedStyle(document.querySelector('.settings-groups button[aria-current="page"] .settings-nav-mark')).backgroundColor,
      };
    })()`);
    const clickAccent = async (value) => {
      await js(`document.querySelector('#setting-appearance-accent-${value}').click(); true`);
      await waitFor(`accent ${value} saved`, `(async () => {
        const settings = await window.gameComposerDesktop.getSettings();
        const input = document.querySelector('[data-setting="appearance.accent"] .settings-choice[data-selected="true"] input');
        return document.documentElement.dataset.accent === '${value}'
          && settings.appearance.accent === '${value}'
          && input?.value === '${value}';
      })()`);
      await wait(200);
    };

    await waitFor('runtime chip', `!/Checking/.test(document.getElementById('runtime-chip-text')?.innerText || 'Checking')`);
    await wait(1000);

    const report = { profile: process.env.GC_QA_USER_DATA || '(module-managed)', accents: {}, nav: {}, controllers: {}, links: {} };

    // Light: click every accent, measuring the live cascade after each click.
    await setTheme('light');
    await open('appearance');
    for (const value of ACCENTS) {
      await clickAccent(value);
      report.accents[`light-${value}`] = await accentState();
      await shot(`settings-light-appearance-${value}`, 1280, 900);
    }
    report.nav.light = await navState();

    // Dark: same picker, and the nav subtitles in the dark grade.
    await setTheme('dark');
    await open('appearance');
    for (const value of ACCENTS) {
      await clickAccent(value);
      report.accents[`dark-${value}`] = await accentState();
      if (value === 'lime' || value === 'amber') await shot(`settings-dark-appearance-${value}`, 1280, 900);
    }
    report.nav.dark = await navState();

    // Controllers still render the item-196 rethink (rows + Test input).
    await setTheme('light');
    await open('controllers');
    report.controllers.light = await js(`({
      rows: document.querySelectorAll('.input-platform').length,
      testPanel: Boolean(document.querySelector('[data-input-test]')),
      openLibrary: Boolean(document.querySelector('[data-action="open-library-controllers"]')),
      phone: Boolean(document.querySelector('[data-input-phone]')),
      reset: document.querySelectorAll('[data-action="reset-controller"]').length,
    })`);
    await shot('settings-light-controllers', 1280, 1100);
    await setTheme('dark');
    await open('controllers');
    report.controllers.dark = await js(`({
      rows: document.querySelectorAll('.input-platform').length,
      testPanel: Boolean(document.querySelector('[data-input-test]')),
      openLibrary: Boolean(document.querySelector('[data-action="open-library-controllers"]')),
      phone: Boolean(document.querySelector('[data-input-phone]')),
    })`);
    await shot('settings-dark-controllers', 1280, 1100);

    // Repository links (item 196) stay real allowlisted anchors.
    await setTheme('light');
    await open('about');
    report.links = await js(`[...document.querySelectorAll('[data-repo-links] a[data-external-link]')].map(a => ({
      key: a.dataset.externalLink, href: a.href, label: a.textContent.trim(), target: a.target,
      aria: a.getAttribute('aria-label'),
    }))`);
    await shot('settings-light-about-repo-links', 1280, 1100);
    await js(`document.querySelector('[data-repo-links]').scrollIntoView({ block: 'center' }); true`);
    await wait(300);
    await shot('settings-light-about-repo-links-lower', 1280, 1100);

    // Spanish: change language with a real click, then read the nav subtitles.
    await open('language');
    await js(`document.querySelector('input[name="language"][value="es"]').click(); true`);
    await waitFor('locale es', `document.documentElement.lang === 'es'`);
    await wait(300);
    await setTheme('light');
    await open('appearance');
    report.nav.esLight = await navState();
    await shot('settings-es-light-appearance', 1280, 900);
    await setTheme('dark');
    await open('appearance');
    report.nav.esDark = await navState();
    await shot('settings-es-dark-appearance', 1280, 900);
    await setTheme('light');
    await open('controllers');
    await shot('settings-es-light-controllers', 1280, 1100);

    // Hard in-script checks: a silent screenshot would not prove behaviour.
    for (const [combo, state] of Object.entries(report.accents)) {
      const value = combo.split('-')[1];
      if (state.dataAccent !== value || state.selected !== value) throw new Error(`accent ${combo} not applied: ${JSON.stringify(state)}`);
    }
    const lightLimes = ACCENTS.map((value) => report.accents[`light-${value}`].lime);
    if (new Set(lightLimes).size !== ACCENTS.length) throw new Error(`accents do not change --lime: ${lightLimes}`);
    for (const [combo, state] of Object.entries(report.nav)) {
      if (state.groupCount !== 9 || state.subtitles.length !== 9) throw new Error(`nav subtitles missing in ${combo}: ${JSON.stringify(state)}`);
      if (state.subtitles.some((item) => !item.text || !item.visible)) throw new Error(`invisible nav subtitle in ${combo}`);
    }
    if (!report.nav.esLight.subtitles.some((item) => item.text === 'Tema, color y movimiento')) throw new Error('ES nav subtitle not localized');
    if (report.links.length !== 3 || report.links.some((link) => !link.href.startsWith('https://github.com/EnzoVezzaro/game-composer'))) throw new Error('repo links changed');

    fs.writeFileSync(path.join(OUT, 'capture-report.json'), `${JSON.stringify(report, null, 2)}\n`);
  },
};
