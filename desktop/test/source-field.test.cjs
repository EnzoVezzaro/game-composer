// source-field.js + library-panel.js: every Library kind can be added from a
// pinned URL or a local path, with the same checks Python applies.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { MockElement, flush } = require('./helpers/mock-dom.cjs');
const field = require('../src/source-field.js');
const { createLibraryPanel, ORIGINS } = require('../src/library-panel.js');
const view = require('../src/views/library.js');
const i18n = require('../src/i18n.js');

const PIN = 'a'.repeat(64);
const CONSOLE = { kind: 'console', id: 'jsnes-nes', name: 'JSNES (NES)', platform: 'nes', manifest: {} };

test('URL checks: https only, no credentials, pin required', () => {
  assert.equal(field.urlProblem('https://x.test/a'), '');
  assert.equal(field.urlProblem('http://x.test/a'), 'source.errorHttps');
  assert.equal(field.urlProblem('file:///etc/passwd'), 'source.errorHttps');
  assert.equal(field.urlProblem('https://u:p@x.test/a'), 'source.errorCredentials');
  assert.equal(field.urlProblem('nope'), 'source.errorUrl');
  assert.deepEqual(field.validateSource({ mode: 'url', url: 'https://x.test/a', sha256: 'abc' }), ['source.errorSha']);
  assert.deepEqual(field.validateSource({ mode: 'url', url: 'https://x.test/a', sha256: PIN }), []);
});

test('path checks: absolute, no URLs, no ..', () => {
  assert.equal(field.pathProblem('/Users/me/a.nes'), '');
  assert.equal(field.pathProblem('~/a.nes'), '');
  assert.equal(field.pathProblem('C:\\games\\a.nes'), '');
  assert.equal(field.pathProblem('games/a.nes'), 'source.errorPathAbsolute');
  assert.equal(field.pathProblem('file:///etc/passwd'), 'source.errorPathUrl');
  assert.equal(field.pathProblem('/a/../etc'), 'source.errorPathDots');
  assert.equal(field.pathProblem(''), 'source.errorPath');
});

test('payload carries exactly one form', () => {
  assert.deepEqual(field.sourcePayload('console', { mode: 'url', url: ' https://x.test/a ', sha256: PIN.toUpperCase(), path: '/ignored', baseId: 'jsnes-nes' }),
    { kind: 'console', url: 'https://x.test/a', sha256: PIN, baseId: 'jsnes-nes' });
  assert.deepEqual(field.sourcePayload('controller', { mode: 'path', path: '/pad.json', url: 'https://ignored', name: 'Pad' }),
    { kind: 'controller', path: '/pad.json', name: 'Pad' });
});

test('every source message exists in English and Spanish', () => {
  const used = new Set();
  for (const file of ['source-field.js', 'library-panel.js', 'shell.js']) {
    const text = fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');
    for (const match of text.matchAll(/'((?:source|library\.origin|library\.from|create\.(?:sourceTemplateFile|fromTemplateFile|templateLoad))[A-Za-z.]*)'/g)) used.add(match[1]);
  }
  for (const kind of ['console', 'game', 'controller']) { used.add(`source.lede.${kind}`); used.add(`source.title.${kind}`); }
  for (const mode of field.MODES) used.add(`source.mode.${mode}`);
  for (const origin of new Set(Object.values(ORIGINS).flat())) used.add(`library.origin.${origin}`);
  used.delete('source'); used.delete('source.lede.'); used.delete('source.title.'); used.delete('source.mode.');
  for (const locale of ['en', 'es']) {
    const table = require(`../src/i18n/${locale}.js`);
    const keys = table.messages || table.default || table;
    for (const key of used) {
      i18n.setLocale(locale);
      assert.notEqual(i18n.t(key), key, `${locale} is missing ${key}`);
    }
    void keys;
  }
  i18n.setLocale('en');
});

function harness(responses = {}) {
  const doc = { activeElement: null };
  const node = (tag, props = {}, children = []) => {
    const item = new MockElement(tag, doc);
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null || value === false) continue;
      if (key === 'text') item.textContent = value;
      else if (key === 'value') item.value = value;
      else if (key === 'className') item.className = value;
      else if (key === 'dataset') Object.assign(item.dataset, value);
      else if (key === 'onClick') item.addEventListener('click', value);
      else item.setAttribute(key, value === true ? '' : String(value));
    }
    for (const child of children) if (child) item.append(child);
    return item;
  };
  const button = (label, onClick) => node('button', { type: 'button', text: label, onClick });
  const calls = [];
  const picks = [];
  const panel = new MockElement('div', doc);
  const state = { catalog: [CONSOLE], library: { consoles: [], games: [], controllers: [] }, epoch: 0 };
  const ctx = {
    node, button, t: i18n.t, state, view, sourceField: field,
    request: async (operation, payload) => { calls.push({ operation, payload }); return responses[operation] ?? {}; },
    desktop: { pickRom: async () => null, pickPath: async (options) => { picks.push(options); return options.folder ? '/home/me/image' : '/home/me/pad.json'; } },
    base: (children) => { panel.replaceChildren(...children.filter(Boolean)); return panel; },
    pageHead: (title) => node('h1', { text: title }),
    noticeLine: () => node('p'), setNotice: () => {}, describe: (error) => ({ message: error.message }),
    navigate: () => {}, loadCatalog: async () => state.catalog,
  };
  const find = (selector) => panel.querySelector(selector);
  const submit = async () => { await find('form').dispatch('submit'); await flush(); };
  return { panel: createLibraryPanel(ctx), calls, picks, find, submit, ctx };
}

test('rebuilding the template source input publishes the saved path on initialization', () => {
  const saved = { mode: 'path', path: '/fixtures/nes-homebrew', url: '', sha256: '' };
  const updates = [];
  const input = field.createSourceInput(harness().ctx, {
    kind: 'template', mode: saved.mode, folder: 'only', values: saved,
    onChange: values => updates.push(values),
  });
  assert.deepEqual(updates, [saved]);
  assert.equal(input.inputs.path.value, saved.path);
});

test('Add console offers registry setup and URL or file', async () => {
  i18n.setLocale('en');
  const h = harness();
  await h.panel.openForm('consoles');
  assert.deepEqual(ORIGINS.console, ['registry', 'source']);
  assert.ok(h.find('[data-origin="source"]'));
  await h.find('[data-origin="source"]').click();
  await flush();
  assert.equal(h.find('form').dataset.form, 'console-source');
});

test('console from URL sends url + pin + base console', async () => {
  const h = harness();
  await h.panel.openForm('consoles', null, 'source');
  await h.find('[data-mode="url"]').click();
  h.find('[name="url"]').value = 'https://cores.test/jsnes.js';
  h.find('[name="sha256"]').value = PIN;
  await h.submit();
  assert.deepEqual(h.calls.at(-1), { operation: 'library.addSource', payload: { kind: 'console', url: 'https://cores.test/jsnes.js', sha256: PIN, baseId: 'jsnes-nes' } });
});

test('console from a folder uses the folder picker', async () => {
  const h = harness();
  await h.panel.openForm('consoles', null, 'source');
  await h.find('[data-action="pick-folder"]').click();
  await flush();
  assert.deepEqual(h.picks, [{ folder: true }]);
  await h.submit();
  assert.deepEqual(h.calls.at(-1).payload, { kind: 'console', path: '/home/me/image', baseId: 'jsnes-nes' });
});

test('controller from a local file uses the file picker, no folder option', async () => {
  const h = harness();
  await h.panel.openForm('controllers', null, 'source');
  assert.equal(h.find('[data-action="pick-folder"]'), null);
  await h.find('[data-action="pick-file"]').click();
  await flush();
  await h.submit();
  assert.deepEqual(h.calls.at(-1), { operation: 'library.addSource', payload: { kind: 'controller', path: '/home/me/pad.json' } });
});

test('controller URL without a pin, or over http, is refused before any request', async () => {
  const h = harness();
  await h.panel.openForm('controllers', null, 'source');
  await h.find('[data-mode="url"]').click();
  h.find('[name="url"]').value = 'http://pads.test/pad.json';
  await h.submit();
  assert.equal(h.calls.length, 0);
  const shown = h.find('.form-errors').textContent;
  assert.match(shown, /Only https:\/\//);
  assert.match(shown, /SHA-256 pin/);
});

test('game from URL needs its console and sends consoleId', async () => {
  const h = harness();
  await h.panel.openForm('games', null, 'url');
  assert.equal(h.find('[data-mode="url"]').getAttribute('aria-checked'), 'true');
  h.find('[name="url"]').value = 'https://games.test/a.nes';
  h.find('[name="sha256"]').value = PIN;
  await h.submit();
  assert.deepEqual(h.calls.at(-1).payload, { kind: 'game', url: 'https://games.test/a.nes', sha256: PIN, consoleId: 'jsnes-nes' });
});

test('cards say where a URL or path item came from', () => {
  const t = i18n.t;
  assert.match(view.summary({ source: 'url', platform: 'nes', baseId: 'jsnes-nes' }, 'consoles', t), /from a pinned URL/);
  assert.match(view.summary({ source: 'local', role: 'build', platform: 'nes' }, 'consoles', t), /local folder/);
  assert.match(view.summary({ source: 'local', platforms: ['nes'] }, 'controllers', t), /nes · from a local file/);
});
