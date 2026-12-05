const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const test = require('node:test');
const { resolveRepositoryRoot, resolveControllerModule } = require('../src/bundle-paths.cjs');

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

test('on macOS the main process can load controller modules outside app.asar', (t) => {
  const resourcesPath = fs.mkdtempSync(path.join(os.tmpdir(), 'kitty-bundle-paths-'));
  t.after(() => fs.rmSync(resourcesPath, { recursive: true, force: true }));
  const options = { resourcesPath, platform: 'darwin' };
  const moduleName = 'pad-input.cjs';
  const source = path.resolve(__dirname, '../virtual-controller', moduleName);
  assert.equal(resolveControllerModule(moduleName, options), source);

  const bundled = path.join(resourcesPath, 'repo', 'desktop', 'virtual-controller');
  fs.mkdirSync(bundled, { recursive: true });
  fs.writeFileSync(path.join(bundled, moduleName), 'module.exports = "extraResources";');
  assert.equal(require(resolveControllerModule(moduleName, options)), 'extraResources');
});

test('electron-builder config bundles every repository path the app reads', () => {
  const pkg = require('../package.json');
  const extra = pkg.build.extraResources.map((entry) => entry.to);
  for (const needed of ['repo/gamecomposer', 'repo/templates', 'repo/specs/game-compose.schema.json', 'repo/sdk/dist', 'repo/sdk/node_modules/yaml', 'repo/desktop/virtual-controller']) {
    assert.ok(extra.includes(needed), `${needed} is bundled`);
  }
  assert.ok(!pkg.build.files.some((pattern) => /^test|docs/.test(pattern)), 'tests and docs are not packaged');
});

test('Linux package keeps relative main-process controller imports inside app.asar', () => {
  const builder = fs.readFileSync(path.resolve(__dirname, '../../scripts/linux/electron-builder.yml'), 'utf8');
  const build = fs.readFileSync(path.resolve(__dirname, '../../scripts/linux/build-inner.sh'), 'utf8');
  assert.ok(builder.includes('  - virtual-controller/**/*'), 'Linux electron-builder files include the controller modules');
  assert.match(build, /cp -R \/src\/desktop\/virtual-controller \/build\/app\/virtual-controller/, 'Linux build stages modules beside src for relative requires');
  for (const modulePath of [
    '../virtual-controller/pad-session.cjs',
    '../virtual-controller/pad-server.cjs',
    '../virtual-controller/pad-input.cjs',
    '../virtual-controller/tunnel.cjs',
    '../virtual-controller/qr.cjs',
  ]) {
    const resolved = path.resolve(__dirname, '../src', modulePath);
    assert.ok(fs.existsSync(resolved), `${modulePath} resolves from packaged src`);
  }
});

test('electron-builder config ships the licence and third-party notices', () => {
  const pkg = require('../package.json');
  const extra = pkg.build.extraResources.map((entry) => entry.to);
  for (const needed of ['repo/LICENSE', 'repo/THIRD_PARTY_NOTICES.md']) assert.ok(extra.includes(needed), `${needed} is bundled`);
  for (const entry of pkg.build.extraResources) {
    assert.ok(fs.existsSync(path.resolve(__dirname, '..', entry.from)), `${entry.from} exists`);
  }
});
