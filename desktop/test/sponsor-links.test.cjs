// Item 191 addition: Ko-fi + GitHub Sponsors rail links. Only the two exact
// URLs leave the app (system browser); every other window.open is denied.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { SPONSOR_URLS, isSponsorUrl, createWindowOpenHandler } = require('../src/sponsor-links.cjs');

const SRC = path.join(__dirname, '..', 'src');
const html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(SRC, 'app.cjs'), 'utf8');

test('allowlist is exactly the two sponsor URLs', () => {
  assert.deepEqual([...SPONSOR_URLS], ['https://ko-fi.com/enzojuniorvezzaro', 'https://github.com/sponsors/EnzoVezzaro']);
  for (const bad of ['https://ko-fi.com/enzojuniorvezzaro/x', 'http://ko-fi.com/enzojuniorvezzaro', 'https://evil.example/https://ko-fi.com/enzojuniorvezzaro', 'https://github.com/sponsors/other', '', null, undefined]) {
    assert.equal(isSponsorUrl(bad), false, String(bad));
  }
});

test('window-open handler opens sponsor URLs externally and always denies', async () => {
  const opened = [];
  const handler = createWindowOpenHandler((url) => { opened.push(url); return Promise.resolve(); });
  for (const url of SPONSOR_URLS) assert.deepEqual(handler({ url }), { action: 'deny' });
  assert.deepEqual(handler({ url: 'https://example.com/' }), { action: 'deny' });
  assert.deepEqual(handler({ url: 'http://127.0.0.1:8080/' }), { action: 'deny' });
  assert.deepEqual(handler(), { action: 'deny' });
  assert.deepEqual(opened, [...SPONSOR_URLS]);
});

test('a failing openExternal never throws out of the handler', async () => {
  const handler = createWindowOpenHandler(() => Promise.reject(new Error('no browser')));
  assert.deepEqual(handler({ url: SPONSOR_URLS[0] }), { action: 'deny' });
  await new Promise((resolve) => setImmediate(resolve));
});

test('app wires the handler and still blocks in-window navigation', () => {
  assert.match(app, /setWindowOpenHandler\(createWindowOpenHandler\(\(url\) => shell\.openExternal\(url\)\)\)/);
  assert.match(app, /will-navigate', \(event\) => event\.preventDefault\(\)/);
});

test('rail has both anchors above Settings, safe rel, localized labels, nothing removed', () => {
  const kofi = html.indexOf('id="rail-kofi"');
  const sponsor = html.indexOf('id="rail-sponsor"');
  const settings = html.indexOf('id="rail-settings-label"');
  const library = html.indexOf('data-route="consoles"');
  assert.ok(library < kofi && kofi < sponsor && sponsor < settings);
  assert.match(html, /<a class="rail-link" id="rail-kofi" href="https:\/\/ko-fi\.com\/enzojuniorvezzaro" target="_blank" rel="noreferrer noopener" aria-label="[^"]+"/);
  assert.match(html, /<a class="rail-link" id="rail-sponsor" href="https:\/\/github\.com\/sponsors\/EnzoVezzaro" target="_blank" rel="noreferrer noopener" aria-label="[^"]+"/);
  assert.match(html, /data-i18n="nav\.kofi"/);
  assert.match(html, /data-i18n="nav\.sponsor"/);
  assert.match(html, /data-i18n="rail\.support"/);
  for (const marker of ['id="nav-project"', 'id="nav-sandboxes"', 'data-route="registry"', 'data-route="consoles"', 'data-route="settings"']) assert.ok(html.includes(marker), marker);
  // Sponsor anchors are not rail buttons, so route highlighting never touches them.
  assert.doesNotMatch(html, /class="rail-button[^"]*" id="rail-(kofi|sponsor)"/);
});
