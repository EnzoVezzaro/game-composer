const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const test = require('node:test');
const { resolveRepositoryRoot } = require('../src/bundle-paths.cjs');

test('a checkout resolves to the repository two folders above desktop/src', () => {
  const root = resolveRepositoryRoot({ isPackaged: false, sourceDirectory: path.join('/work', 'repo', 'desktop', 'src') });
  assert.equal(root, path.join('/work', 'repo'));
});

test('the default source directory is the real repository root', () => {
  assert.equal(resolveRepositoryRoot(), path.resolve(__dirname, '../..'));
});

test('a packaged app resolves to Contents/Resources/repo', () => {
  const resources = '/Applications/Kitty.app/Contents/Resources';
  assert.equal(resolveRepositoryRoot({ isPackaged: true, resourcesPath: resources }), path.join(resources, 'repo'));
});

test('a packaged app without resourcesPath fails loudly', () => {
  assert.throws(() => resolveRepositoryRoot({ isPackaged: true }), /resourcesPath/);
});

test('electron-builder config bundles every repository path the app reads', () => {
  const pkg = require('../package.json');
  const extra = pkg.build.extraResources.map((entry) => entry.to);
  for (const needed of ['repo/gamecomposer', 'repo/templates', 'repo/specs/game-compose.schema.json', 'repo/sdk/dist', 'repo/sdk/node_modules/yaml', 'repo/desktop/virtual-controller']) {
    assert.ok(extra.includes(needed), `${needed} is bundled`);
  }
  assert.ok(!pkg.build.files.some((pattern) => /^test|docs/.test(pattern)), 'tests and docs are not packaged');
});

test('electron-builder config ships the licence and third-party notices', () => {
  const pkg = require('../package.json');
  const extra = pkg.build.extraResources.map((entry) => entry.to);
  for (const needed of ['repo/LICENSE', 'repo/THIRD_PARTY_NOTICES.md']) assert.ok(extra.includes(needed), `${needed} is bundled`);
  for (const entry of pkg.build.extraResources) {
    assert.ok(fs.existsSync(path.resolve(__dirname, '..', entry.from)), `${entry.from} exists`);
  }
});
