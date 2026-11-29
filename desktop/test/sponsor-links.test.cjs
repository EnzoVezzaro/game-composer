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

test('repository links: exactly repo, issues and releases join the allowlist; look-alikes stay denied', () => {
  const { REPO_URLS, EXTERNAL_URLS, isExternalUrl, openAllowed } = require('../src/sponsor-links.cjs');
  assert.deepEqual({ ...REPO_URLS }, {
    repo: 'https://github.com/EnzoVezzaro/game-composer',
    issues: 'https://github.com/EnzoVezzaro/game-composer/issues',
    releases: 'https://github.com/EnzoVezzaro/game-composer/releases',
  });
  assert.deepEqual([...EXTERNAL_URLS], [...SPONSOR_URLS, ...Object.values(REPO_URLS)]);
  for (const bad of ['https://github.com/EnzoVezzaro/game-composer/', 'https://github.com/EnzoVezzaro/game-composer/pulls',
    'http://github.com/EnzoVezzaro/game-composer', 'https://github.com/EnzoVezzaro/game-composer-registry', 'https://github.com.evil/EnzoVezzaro/game-composer',
    'https://github.com/EnzoVezzaro/game-composer/releases?x=1', 'file:///etc/passwd', 'javascript:alert(1)']) {
    assert.equal(isExternalUrl(bad), false, bad);
  }
  const opened = [];
  const handler = createWindowOpenHandler((url) => { opened.push(url); return Promise.resolve(); });
  for (const url of Object.values(REPO_URLS)) assert.deepEqual(handler({ url }), { action: 'deny' });
  assert.deepEqual(handler({ url: 'https://github.com/EnzoVezzaro/other' }), { action: 'deny' });
  assert.deepEqual(opened, Object.values(REPO_URLS));
  assert.equal(openAllowed((url) => opened.push(url), 'https://example.com/'), false);
  assert.equal(openAllowed(() => { throw new Error('no browser'); }, REPO_URLS.repo), false);
  assert.equal(openAllowed(null, REPO_URLS.repo), false);
});

test('Help menu opens the repository links through the same allowlist, never an in-app window', () => {
  assert.match(app, /const \{ createWindowOpenHandler, openAllowed, REPO_URLS \} = require\('\.\/sponsor-links\.cjs'\);/);
  assert.match(app, /\{ label: 'Help', role: 'help', submenu: \[/);
  for (const key of ['repo', 'issues', 'releases']) {
    assert.match(app, new RegExp(`click: \\(\\) => openAllowed\\(\\(url\\) => shell\\.openExternal\\(url\\), REPO_URLS\\.${key}\\)`));
  }
  assert.doesNotMatch(app, /new BrowserWindow\([^)]*github/);
});
