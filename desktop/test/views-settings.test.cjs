// views/settings.js — grouped screens, escaping, product name, menu-bar key.
const test = require('node:test');
const assert = require('node:assert/strict');
const settingsView = require('../src/views/settings.js');
const settingsSchema = require('../src/settings-schema.js');
const product = require('../src/product.js');
const i18n = require('../src/i18n.js');

const base = () => structuredClone(settingsSchema.defaults);

test('all nine groups rendered; gear targets; reset per group', () => {
  assert.deepEqual(settingsView.groups, ['appearance','language','runtime','registry','library','sandboxes','controllers','menuBar','about']);
  const html = settingsView.render(base(), i18n.t, 'appearance');
  for (const g of settingsView.groups) assert.ok(html.includes(`data-group="${g}"`), g);
  assert.ok(html.includes('aria-current="page"'));
  assert.ok(html.includes('data-reset-group="appearance"'));
});

test('appearance: theme light/dark/system, accent, density, reduced motion', () => {
  const html = settingsView.render(base(), i18n.t, 'appearance');
  assert.ok(html.includes('name="appearance.theme"'));
  for (const v of ['system','light','dark']) assert.ok(html.includes(`value="${v}"`));
  assert.ok(html.includes('name="appearance.accent"'));
  assert.ok(html.includes('name="appearance.density"'));
  assert.ok(html.includes('name="appearance.reducedMotion"'));
});

test('accent picker: four named choices, checked state follows the saved value, and CSS applies it', () => {
  const accents = ['lime', 'mint', 'blue', 'amber'];
  const html = settingsView.render(base(), i18n.t, 'appearance');
  const readChoices = (markup) => Object.fromEntries([...markup.matchAll(/<label class="settings-choice accent-choices" data-selected="(true|false)">[\s\S]*?<input[^>]*value="([^"]+)"/g)].map((match) => [match[2], match[1] === 'true']));
  const choices = readChoices(html);
  for (const value of accents) {
    assert.match(html, new RegExp(`<input id="setting-appearance-accent-${value}" type="radio" name="appearance\\.accent" value="${value}"`));
    assert.ok(html.includes(`data-accent-swatch="${value}"`), `swatch ${value}`);
    assert.ok(html.includes(i18n.t(`settings.accent${value[0].toUpperCase()}${value.slice(1)}`)), `label ${value}`);
  }
  assert.deepEqual(choices, { lime: true, mint: false, blue: false, amber: false });

  const saved = base(); saved.appearance.accent = 'amber';
  const amber = settingsView.render(saved, i18n.t, 'appearance');
  assert.match(amber, /<input id="setting-appearance-accent-amber"[^>]*checked>/);
  assert.deepEqual(readChoices(amber), { lime: false, mint: false, blue: false, amber: true });
  assert.equal(settingsSchema.validate(saved).value.appearance.accent, 'amber');
  assert.equal(settingsSchema.validate({ appearance: { accent: 'unknown' } }).value.appearance.accent, 'lime');

  const tokens = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'src', 'styles', 'tokens.css'), 'utf8');
  const values = accents.map((value) => {
    const block = new RegExp(`:root\\[data-accent='${value}'\\] \\{([^}]*)\\}`).exec(tokens);
    assert.ok(block, `token block ${value}`);
    return /--lime:\s*(#[0-9a-f]{6})/i.exec(block[1])?.[1];
  });
  assert.ok(values.every(Boolean) && new Set(values).size === accents.length, `distinct accent colours: ${values}`);
});

test('language English + Spanish', () => {
  const html = settingsView.render(base(), i18n.t, 'language');
  assert.ok(html.includes('name="language"') && html.includes('value="en"') && html.includes('value="es"'));
});

test('runtime: kiri path/socket + version, python + re-detect, defaults, port range', () => {
  const html = settingsView.render(base(), i18n.t, 'runtime');
  for (const name of ['runtime.kiriPath','runtime.socket','runtime.pythonPath','runtime.defaultCpus','runtime.defaultMemory','runtime.portStart','runtime.portEnd'])
    assert.ok(html.includes(`name="${name}"`), name);
  assert.ok(html.includes('data-kiri-version'));
  assert.ok(html.includes('data-action="redetect-python"'));
});

test('registry: url, pinned version, cache + clear, offline', () => {
  const html = settingsView.render(base(), i18n.t, 'registry');
  assert.ok(html.includes('name="registry.url"'));
  assert.ok(html.includes('name="registry.pinnedVersion"'));
  assert.ok(html.includes('name="registry.cacheSizeMb"'));
  assert.ok(html.includes('data-action="clear-cache"'));
  assert.ok(html.includes('name="registry.offline"'));
});

test('library data folder + open in finder', () => {
  const html = settingsView.render(base(), i18n.t, 'library');
  assert.ok(html.includes('name="library.dataFolder"') && html.includes('data-action="open-folder"'));
});

test('sandboxes: restart policy, confirm down, keep data', () => {
  const html = settingsView.render(base(), i18n.t, 'sandboxes');
  assert.ok(html.includes('name="sandboxes.restart"'));
  assert.ok(html.includes('name="sandboxes.confirmDown"'));
  assert.ok(html.includes('name="sandboxes.keepData"'));
});

test('controllers & input: without the catalog yet it says detecting, never a raw id field', () => {
  const s = base(); s.controllers = { defaults: { nes: 'nes-pad' } };
  const html = settingsView.render(s, i18n.t, 'controllers');
  assert.ok(html.includes('data-source="detecting"'));
  assert.doesNotMatch(html, /<input[^>]*name="controllers\.defaults/);
  assert.ok(html.includes('data-action="open-library-controllers"'));
});

test('menu bar exposes only the item-175 showInMenuBar key', () => {
  const s = base(); s.showInMenuBar = true;
  const html = settingsView.render(s, i18n.t, 'menuBar');
  assert.ok(html.includes('name="showInMenuBar"') && html.includes('checked'));
});

test('about shows product name + versions + licenses; single product-name constant', () => {
  const html = settingsView.render(base(), i18n.t, 'about');
  assert.ok(html.includes(product.PRODUCT_NAME));
  assert.equal(settingsView.PRODUCT_NAME, product.PRODUCT_NAME);
  assert.ok(html.includes('Versions') && html.includes('Licenses'));
});

test('escapes configured values; no hard-coded copy (localized)', () => {
  const s = base(); s.library = { dataFolder: '</script><b>' };
  const html = settingsView.render(s, i18n.t, 'library');
  assert.ok(html.includes('&lt;/script&gt;&lt;b&gt;') && !html.includes('</script><b>'));
  const unknown = settingsView.render(base(), i18n.t, 'x'); // unknown group -> appearance
  assert.ok(unknown.includes('data-group="appearance"'));
});

// ---------- effective values per section ----------

const DETECTED = {
  python: { ok: true, executable: '/repo/.venv/bin/python', source: 'repository .venv', version: '3.12.9' },
  kiri: { ok: true, executable: '/Users/u/.kiri/bin/kiri', source: '~/.kiri/bin', version: '0.2.2', engine: '27.5.1', socket: '/Users/u/.kiri/run/docker.sock', socketSource: '~/.kiri/run' },
  registry: { url: 'https://raw.githubusercontent.com/o/r/fddd40bd15b9646b41bc1b55983f3a19ee3ee0c7/index.json', cacheDir: '/Users/u/Library/Caches/Game Composer' },
  library: { dataFolder: '/Users/u/Library/Application Support/Game Composer' },
  app: { version: '0.1.0', revision: '1ab358e', electron: '38.1.0', chrome: '140.0', node: '22.0.0', platform: 'darwin arm64' },
};
const ctx = (extra = {}) => ({ detected: DETECTED, registryStatus: { status: 'online', count: 12 }, controllers: { platforms: [{ platform: 'nes', name: 'NES', consoles: [{ id: 'jsnes-nes', name: 'JSNES (NES)', source: 'registry' }], options: [{ id: 'nes-pad', name: 'NES-style pad', source: 'registry' }], suggested: 'nes-pad' }] }, ...extra });
const valueOf = (html, name) => (new RegExp(`name="${name.replace('.', '\\.')}"[^>]*value="([^"]*)"`).exec(html) || [])[1];
const sourceAfter = (html, name) => (new RegExp(`data-setting="${name.replace('.', '\\.')}"[\\s\\S]*?data-source="([a-z]+)"`).exec(html) || [])[1];

test('runtime: detected Kiri path, version, socket and Python fill the fields, marked auto-detected', () => {
  const html = settingsView.render(base(), i18n.t, 'runtime', ctx());
  assert.equal(valueOf(html, 'runtime.kiriPath'), '/Users/u/.kiri/bin/kiri');
  assert.equal(valueOf(html, 'runtime.socket'), '/Users/u/.kiri/run/docker.sock');
  assert.equal(valueOf(html, 'runtime.pythonPath'), '/repo/.venv/bin/python');
  assert.match(html, /<output data-kiri-version data-value="kiriVersion">0\.2\.2<\/output>/);
  assert.match(html, /data-value="pythonVersion">3\.12\.9</);
  assert.equal(sourceAfter(html, 'runtime.kiriPath'), 'detected');
  assert.ok(html.includes('Auto-detected · ~/.kiri/bin'));
  assert.ok(html.includes('Auto-detected · repository .venv'));
  assert.equal(sourceAfter(html, 'runtime.defaultCpus'), 'default');
});

test('runtime: an override is shown as the user setting with the detected value beside it', () => {
  const s = base(); s.runtime.kiriPath = '/opt/kiri';
  const html = settingsView.render(s, i18n.t, 'runtime', ctx({ detected: { ...DETECTED, kiri: { ...DETECTED.kiri, executable: '/opt/kiri', source: 'override' } } }));
  assert.equal(valueOf(html, 'runtime.kiriPath'), '/opt/kiri');
  assert.equal(sourceAfter(html, 'runtime.kiriPath'), 'override');
  assert.ok(html.includes('Your setting'));
});

test('runtime: nothing detected says why; still detecting says so (never blank)', () => {
  const missing = settingsView.render(base(), i18n.t, 'runtime', ctx({ detected: { ...DETECTED, kiri: { ok: false, reason: 'not-found', executable: '', socket: '', socketSource: '' }, python: { ok: false, reason: 'no-python', message: 'x' } } }));
  assert.ok(missing.includes('Not detected · Kiri was not found on PATH'));
  assert.ok(missing.includes('No Python 3.10+ interpreter'));
  const detecting = settingsView.render(base(), i18n.t, 'runtime', {});
  assert.equal(sourceAfter(detecting, 'runtime.kiriPath'), 'detecting');
  assert.ok(detecting.includes('aria-busy="true"'));
});

test('runtime: two Re-detect buttons are v6 buttons with distinct accessible names next to their fields', () => {
  const html = settingsView.render(base(), i18n.t, 'runtime', ctx());
  const kiri = /data-setting="runtime\.kiriPath"[\s\S]*?<\/div><\/div>/.exec(html)[0];
  const python = /data-setting="runtime\.pythonPath"[\s\S]*?<\/div><\/div>/.exec(html)[0];
  assert.match(kiri, /class="button small" data-action="redetect-kiri" aria-label="Re-detect Kiri"/);
  assert.match(python, /class="button small" data-action="redetect-python" aria-label="Re-detect Python"/);
  i18n.setLocale('es');
  try {
    const es = settingsView.render(base(), i18n.t, 'runtime', ctx());
    assert.ok(es.includes('aria-label="Volver a detectar Kiri"') && es.includes('aria-label="Volver a detectar Python"'));
    assert.ok(es.includes('Detectado automáticamente · ~/.kiri/bin'));
  } finally { i18n.setLocale('en'); }
});

test('no browser-default controls in any section: buttons use .button, checkboxes are switches', () => {
  for (const group of settingsView.groups) {
    const html = settingsView.render(base(), i18n.t, group, ctx());
    const section = html.slice(html.indexOf('<section'));
    for (const tagHtml of section.match(/<button[^>]*>/g) || []) assert.match(tagHtml, /class="button/, `${group}: ${tagHtml}`);
    for (const box of section.match(/<input[^>]*type="checkbox"[^>]*>/g) || []) assert.match(box, /class="switch"[^>]*role="switch"/, `${group}: ${box}`);
    for (const control of section.match(/<(input|select)[^>]*>/g) || []) assert.match(control, /id="setting-/, `${group}: labelled control ${control}`);
  }
});

test('registry: status, effective index URL, pinned commit and cache folder', () => {
  const html = settingsView.render(base(), i18n.t, 'registry', ctx());
  assert.ok(html.includes('Online · 12 entries'));
  assert.equal(valueOf(html, 'registry.url'), DETECTED.registry.url);
  assert.equal(valueOf(html, 'registry.pinnedVersion'), 'fddd40bd15b9');
  assert.ok(html.includes('/Users/u/Library/Caches/Game Composer'));
  assert.match(html, /data-action="refresh-registry" aria-label="Refresh registry status"/);
  assert.match(html, /data-action="clear-cache"[^>]*disabled/);
  const unread = settingsView.render(base(), i18n.t, 'registry', ctx({ registryStatus: { status: 'unknown', count: 0 } }));
  assert.ok(unread.includes('The registry has not been read yet'));
});

test('library: detected data folder fills the field; Open in Finder is labelled', () => {
  const html = settingsView.render(base(), i18n.t, 'library', ctx());
  assert.equal(valueOf(html, 'library.dataFolder'), DETECTED.library.dataFolder);
  assert.match(html, /data-action="open-folder" aria-label="Open library data folder in Finder"/);
});

test('appearance, language, sandboxes, menu bar show defaults marked as default', () => {
  for (const [group, name] of [['appearance', 'appearance.theme'], ['language', 'language'], ['sandboxes', 'sandboxes.restart'], ['menuBar', 'showInMenuBar']]) {
    const html = settingsView.render(base(), i18n.t, group, ctx());
    assert.equal(sourceAfter(html, name), 'default', group);
  }
  const menu = settingsView.render(base(), i18n.t, 'menuBar', ctx());
  assert.match(menu, /name="showInMenuBar" type="checkbox" role="switch" checked/); // same default as the tray
  const s = base(); s.language = 'es';
  assert.equal(sourceAfter(settingsView.render(s, i18n.t, 'language', ctx()), 'language'), 'override');
});

test('controllers & input: one row per platform with a clean name, the suggested pad and where it comes from', () => {
  const html = settingsView.render(base(), i18n.t, 'controllers', ctx());
  assert.match(html, /<h2>Controllers &amp; input<\/h2>/);
  assert.match(html, /name="controllers\.defaults\.nes"/);
  assert.match(html, /<option value="nes-pad" selected>NES-style pad · Registry<\/option>/);
  assert.match(html, /<label for="setting-controllers-defaults-nes"><span class="input-platform-icon" aria-hidden="true"><svg[\s\S]*?<\/span><span>NES<\/span><\/label>/);
  assert.equal(sourceAfter(html, 'controllers.defaults.nes'), 'default');
  assert.ok(html.includes('Suggested · Registry'));
  assert.ok(html.includes('Consoles: JSNES (NES)'));
  assert.ok(html.includes('Used when you create a world'));
  assert.match(html, /data-action="reset-controller" data-platform="nes" aria-label="Reset NES to the suggested controller" disabled/);
  assert.ok(html.includes('data-input-test') && html.includes('id="setting-input-test-platform"'));
  assert.ok(html.includes('data-input-phone'));
  assert.ok(html.includes('data-reset-group="controllers"'));
  const offline = settingsView.render(base(), i18n.t, 'controllers', ctx({ controllers: { platforms: [], error: 'offline' } }));
  assert.ok(offline.includes('The registry could not be read: offline'));
});

test('controllers & input: a saved choice is marked, can be reset, and a stale one falls back to the suggestion', () => {
  const platforms = [{ platform: 'nes', name: 'NES', consoles: [], suggested: 'nes-pad', options: [
    { id: 'controller-abc', name: 'My pad', source: 'library' }, { id: 'nes-pad', name: 'NES-style pad', source: 'registry' }] }];
  const s = base(); s.controllers = { defaults: { nes: 'controller-abc' } };
  const html = settingsView.render(s, i18n.t, 'controllers', ctx({ controllers: { platforms } }));
  assert.match(html, /<optgroup label="Your Library"><option value="controller-abc" selected>My pad · Library<\/option><\/optgroup><optgroup label="Registry">/);
  assert.equal(sourceAfter(html, 'controllers.defaults.nes'), 'override');
  assert.ok(html.includes('Your choice · Library'));
  assert.doesNotMatch(html, /data-platform="nes" aria-label="[^"]*" disabled/);
  s.controllers.defaults.nes = 'gone-pad';
  const stale = settingsView.render(s, i18n.t, 'controllers', ctx({ controllers: { platforms } }));
  assert.ok(stale.includes('gone-pad is no longer available'));
  assert.match(stale, /<option value="nes-pad" selected>/);
  i18n.setLocale('es');
  try {
    const es = settingsView.render(s, i18n.t, 'controllers', ctx({ controllers: { platforms } }));
    assert.ok(es.includes('Mandos y entrada') && es.includes('Volver al sugerido') && es.includes('Probar entrada'));
  } finally { i18n.setLocale('en'); }
});

test('about: updates channel and real versions (app, build, Electron, Python, Kiri)', () => {
  const html = settingsView.render(base(), i18n.t, 'about', ctx());
  for (const value of ['0.1.0', '1ab358e', '38.1.0', '3.12.9', '0.2.2', 'darwin arm64']) assert.ok(html.includes(`>${value}<`), value);
  assert.ok(html.includes('Update with git pull'));
  assert.ok(html.includes('MIT licensed'));
  assert.match(html, /data-action="redetect-all"/);
});

test('about: repository, issues and releases links open in the browser through the allowlist', () => {
  const { EXTERNAL_URLS } = require('../src/sponsor-links.cjs');
  const html = settingsView.render(base(), i18n.t, 'about', ctx());
  for (const [key, url] of Object.entries(settingsView.REPO_LINKS)) {
    assert.ok(EXTERNAL_URLS.includes(url), url);
    assert.match(html, new RegExp(`<a class="settings-link" href="${url.replace(/[/.]/g, '\\$&')}" target="_blank" rel="noreferrer noopener" data-external-link="${key}" aria-label="[^"]+\\(opens in browser\\)">`));
  }
  assert.ok(html.indexOf('See new releases on GitHub') > html.indexOf('Update channel'));
});
