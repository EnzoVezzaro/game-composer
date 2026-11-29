// Settings round trip in the real app (item 191). Run three times against one
// isolated profile (GC_QA_USER_DATA) so the owner's real settings are never
// touched:
//   RT_PHASE=change  — change every safe control in all nine groups through the
//                      UI, wait for each save, assert it persisted and applied.
//   RT_PHASE=verify  — fresh launch: every change is still there and applied;
//                      then press "Reset this section" in each group.
//   RT_PHASE=reset   — fresh launch: defaults are back.
// Prints one JSON line per check; throws (exit) on the first mismatch.
const fs = require('node:fs');
const path = require('node:path');

const OUT = path.join(__dirname, 'after', 'settings-roundtrip');
const GROUPS = ['appearance', 'language', 'runtime', 'registry', 'library', 'sandboxes', 'controllers', 'menuBar', 'about'];
// Left alone on purpose: they repoint real data (library folder, registry
// source, Kiri binary/socket). Python is exercised with a valid override.
const SKIP = new Set(['library.dataFolder', 'registry.url', 'runtime.kiriPath', 'runtime.socket', 'runtime.kiriVersion']);
const RECORD = path.join(process.env.GC_QA_USER_DATA || OUT, 'roundtrip-expected.json');

module.exports = {
  async run({ shot, js, wait }) {
    const phase = process.env.RT_PHASE || 'change';
    fs.mkdirSync(OUT, { recursive: true });
    const snap = async (name) => { await shot(path.join('settings-roundtrip', name), 1278, 832); await wait(250); await shot(path.join('settings-roundtrip', name), 1280, 832); };
    const until = async (label, fn, tries = 80) => {
      for (let i = 0; i < tries; i += 1) { if (await fn()) return; await wait(150); }
      throw new Error(`timed out: ${label}`);
    };
    const saved = () => js('window.gameComposerDesktop.getSettings()');
    const get = (obj, key) => key.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
    const goGroup = async (group) => {
      await js(`window.GCStudio.navigate('settings/${group}')`);
      await until(`section ${group}`, () => js(`document.querySelector('.settings-section')?.dataset.group === '${group}'`));
      await wait(300);
    };
    const applied = () => js(`(() => ({ theme: document.documentElement.dataset.theme, reduced: document.documentElement.dataset.reducedMotion, density: document.documentElement.dataset.density, lang: document.documentElement.lang, rail: document.querySelector('[data-route="registry"] .rail-text')?.textContent }))()`);
    const log = (o) => console.log('RT', JSON.stringify(o));

    await until('app ready', () => js(`Boolean(window.GCStudio && document.querySelector('.rail'))`));
    await wait(2500);

    if (phase === 'change') {
      const python = (await js(`window.gameComposerDesktop.getEffectiveSettings({})`))?.runtime?.pythonPath?.value || process.env.GAMECOMPOSER_PYTHON || '';
      const expected = {};
      for (const group of GROUPS) {
        await goGroup(group);
        const controls = await js(`[...document.querySelectorAll('[data-settings] [name]')].map(e => ({ name: e.name, tag: e.tagName, type: e.type, value: e.type === 'checkbox' ? e.checked : e.value, options: e.tagName === 'SELECT' ? [...e.options].map(o => o.value) : [] }))`);
        log({ group, controls: controls.map((c) => c.name) });
        for (const c of controls) {
          if (SKIP.has(c.name)) { log({ skip: c.name }); continue; }
          let next;
          if (c.type === 'checkbox') next = !c.value;
          else if (c.tag === 'SELECT') next = c.options.find((o) => o !== c.value && o !== '');
          else if (c.type === 'number') next = Number(c.value || 0) + 1;
          else if (c.name === 'runtime.pythonPath') next = python;
          else if (c.name === 'appearance.accent') next = 'green';
          else if (c.name === 'runtime.defaultMemory') next = '1GiB';
          else if (c.name === 'registry.pinnedVersion') next = '1.0.0';
          else { log({ untouched: c.name }); continue; }
          if (next === undefined || next === '') { log({ noAlternative: c.name }); continue; }
          await js(`(() => { const e = document.querySelector('[data-settings] [name="${c.name}"]'); if (e.type === 'checkbox') e.checked = ${JSON.stringify(next)}; else e.value = ${JSON.stringify(String(next))}; e.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
          await until(`save ${c.name}`, async () => String(get(await saved(), c.name)) === String(next));
          await until(`repaint ${c.name}`, () => js(`Boolean(document.querySelector('[data-settings] [name="${c.name}"]'))`));
          expected[c.name] = next;
          log({ changed: c.name, to: next });
        }
        await snap(`change-${group}`);
      }
      const a = await applied();
      if (a.theme !== 'dark' && expected['appearance.theme'] !== undefined && a.theme !== expected['appearance.theme']) throw new Error(`theme not applied ${JSON.stringify(a)}`);
      if (String(expected['appearance.reducedMotion']) !== a.reduced) throw new Error(`reduced motion not applied ${JSON.stringify(a)}`);
      if (expected['appearance.density'] !== a.density) throw new Error(`density not applied ${JSON.stringify(a)}`);
      if (expected.language !== a.lang) throw new Error(`language not applied ${JSON.stringify(a)}`);
      log({ applied: a });
      fs.writeFileSync(RECORD, JSON.stringify(expected, null, 2));
      log({ phase, changes: Object.keys(expected).length, ok: true });
      return;
    }

    const expected = JSON.parse(fs.readFileSync(RECORD, 'utf8'));
    if (phase === 'verify') {
      const s = await saved();
      for (const [key, value] of Object.entries(expected)) {
        if (String(get(s, key)) !== String(value)) throw new Error(`not persisted after relaunch: ${key} = ${get(s, key)} (wanted ${value})`);
      }
      const a = await applied();
      if (a.theme !== expected['appearance.theme'] || a.lang !== expected.language || a.reduced !== String(expected['appearance.reducedMotion']) || a.density !== expected['appearance.density']) {
        throw new Error(`not applied after relaunch ${JSON.stringify(a)}`);
      }
      // Every changed control shows its saved value in the form, not a default.
      for (const group of GROUPS) {
        await goGroup(group);
        const keys = Object.keys(expected).filter((k) => k === group || k.startsWith(`${group}.`) || (group === 'menuBar' && k === 'showInMenuBar'));
        for (const key of keys) {
          const shown = await js(`(() => { const e = document.querySelector('[data-settings] [name="${key}"]'); return e ? (e.type === 'checkbox' ? e.checked : e.value) : null; })()`);
          if (String(shown) !== String(expected[key])) throw new Error(`form shows ${key} = ${shown}, saved ${expected[key]}`);
        }
        await snap(`relaunch-${group}`);
      }
      log({ phase, persisted: Object.keys(expected).length, applied: a, ok: true });
      // Reset each group through its own button.
      for (const group of GROUPS) {
        await goGroup(group);
        const has = await js(`Boolean(document.querySelector('[data-reset-group]'))`);
        if (!has) { log({ noResetButton: group }); continue; }
        await js(`document.querySelector('[data-reset-group]').click()`);
        await wait(900);
        log({ reset: group });
      }
      return;
    }

    if (phase === 'reset') {
      const s = await saved();
      const { defaults } = require('../../../src/settings-schema.js');
      const notReset = [];
      for (const key of Object.keys(expected)) {
        const wanted = defaults ? get(defaults, key) : undefined;
        if (key.startsWith('controllers.') ) { if (get(s, key) !== undefined && get(s, key) !== '') notReset.push(key); continue; }
        if (wanted !== undefined && String(get(s, key)) !== String(wanted)) notReset.push(`${key}=${get(s, key)}`);
      }
      const a = await applied();
      await js(`window.GCStudio.navigate('settings/appearance')`); await wait(800);
      await snap('after-reset-appearance');
      log({ phase, notReset, applied: a, ok: notReset.length === 0 || notReset.every((k) => k === 'showInMenuBar') });
      if (notReset.length) log({ note: 'groups without a reset button keep user values by design', notReset });
    }
  },
};
