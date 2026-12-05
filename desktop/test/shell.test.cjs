// Focused tests for the phase-5 shell: IA routes, three-stage flow, real-state
// voxel mapping, local-only assets and truthful operational copy.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SRC = path.join(__dirname, '..', 'src');
const ROOT = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(SRC, file), 'utf8');
const routes = require('../src/shell-routes.js');
const html = read('index.html');
const shell = read('shell.js');
const renderer = read('renderer.js');
const en = require('../src/i18n/en.js');
const es = require('../src/i18n/es.js');

test('the routed shell keeps every destination id and adds the subroutes', () => {
  assert.deepEqual([...routes.DESTINATIONS], ['project', 'sandboxes', 'registry', 'consoles', 'games', 'controllers', 'settings', 'wizard']);
  for (const id of ['nav-project', 'nav-sandboxes', 'view-project', 'view-sandboxes']) assert.ok(html.includes(`id="${id}"`), id);
  for (const route of ['registry', 'settings']) assert.ok(html.includes(`data-route="${route}"`), route);
  assert.ok(shell.includes("for (const route of ['consoles', 'games', 'controllers'])"), 'library keeps all three route ids as tabs');
  assert.deepEqual(routes.parseRoute('registry/detail/game-x'), { kind: 'registry/detail', id: 'game-x', group: '' });
  assert.deepEqual(routes.parseRoute('settings/appearance'), { kind: 'settings', id: '', group: 'appearance' });
  assert.deepEqual(routes.parseRoute('sandbox/%2Ftmp%2Fdemo.yml%231'), { kind: 'sandbox', id: '/tmp/demo.yml', group: '1' });
  assert.equal(routes.isShellRoute('discover'), false);
  assert.equal(routes.isShellRoute('registry'), true);
});

test('creation flow is exactly Select / Configure / Review & Launch', () => {
  assert.deepEqual([...routes.STAGES], ['select', 'configure', 'review']);
  assert.ok(shell.includes("button(w.stage === 2 ? t('action.create') : t('action.next')"));
  assert.ok(shell.includes("if (w.stage === 0)"));
  assert.ok(shell.includes("if (w.stage === 1)"));
  // Python validation is used in both the Create flow and the manifest editor.
  assert.ok((shell.match(/manifest\.validate/g) || []).length >= 2);
  assert.ok(shell.includes('manifest.dump') && shell.includes('manifest.parse'));
});

test('Create keeps every source type, offers inline template previews, and gates progression', () => {
  for (const kind of ['template', 'library', 'local', 'url', 'templateFile']) {
    assert.ok(shell.includes(`['${kind}', t('create.source`), `Create source ${kind} stays available`);
  }
  assert.ok(shell.includes("state.catalog.filter((entry) => entry.kind === 'template')"));
  assert.ok(shell.includes("request('registry.preview', { kind: 'template', id: w.source.id })"));
  assert.ok(shell.includes("request('manifest.parse', { text: w.manifestText })"));
  assert.ok(shell.includes('primary.disabled = w.stage === 0 ? !(hasName && hasSource)'));
  assert.ok(shell.includes("w.stage === 2 ? !w.validation?.ok : false"));
  assert.ok(shell.includes('className: \'review-confirmation\''));
  const routedStyles = read(path.join('styles', 'opus-pages.css'));
  assert.ok(routedStyles.includes('.wizard-template-option[aria-pressed="true"]'));
  assert.ok(routedStyles.includes('#runtime-chip-text { max-width: 110px; overflow: hidden; text-overflow: ellipsis; }'));
});

test('voxel input is real Kiri state only: five states, no metrics, error maps to failed', () => {
  assert.equal(routes.voxelStatus('error'), 'failed');
  assert.equal(routes.voxelStatus('weird'), 'unknown');
  const instances = routes.voxelInstances([{ key: 'p#1#nes', project: 'p', instance: '1', service: 'nes', name: 'World', status: 'running', cpu: 99, ram: '8GB', uptime: '10h' }]);
  assert.deepEqual({ ...instances[0] }, { key: 'p#1#nes', project: 'p', instance: '1', service: 'nes', name: 'World', status: 'running' });
  assert.ok(!Object.keys(instances[0]).some((key) => ['cpu', 'ram', 'uptime', 'progress', 'health'].includes(key)));
  assert.ok(renderer.includes("status: row.status === 'error' ? 'failed' : row.status"));
});

test('operational detail labels declared resources and refuses invented uptime', () => {
  assert.ok(renderer.includes("['Uptime', 'not reported by Kiri']"));
  assert.ok(renderer.includes("['Declared CPUs'"));
  assert.ok(renderer.includes("['Declared memory'"));
  assert.ok(renderer.includes("['Health probe', row.health]"));
  assert.ok(!renderer.includes('Math.random'));
});

test('shell exposes one navigation entry point and never simulates an assistant', () => {
  assert.ok(renderer.includes('Object.assign(root.GCStudio'));
  assert.ok(shell.includes('Object.assign(studio, { navigate, back'));
  assert.ok(!/chatbot|assistant|simulated\s+ai|fake\s+ai/i.test(shell));
  assert.ok(!shell.includes('sandbox.create(')); // creation goes through validated IPC only
  assert.ok(shell.includes("start: false"));
});

test('CSP stays strict and every script/style/font/3D asset is local', () => {
  assert.match(html, /Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
  assert.doesNotMatch(html, /<link[^>]+href="https?:/i);
  assert.ok(html.includes('./assets/vendor/three.min.js'));
  assert.ok(html.includes('./styles/motion.css'));
  assert.ok(html.includes('./shell-routes.js'));
  const tokens = read(path.join('styles', 'tokens.css'));
  assert.doesNotMatch(tokens, /https?:\/\/|@import/i);
  assert.match(tokens, /url\('\.\.\/assets\/fonts\/pixelify-sans-700\.woff2'\)/);
  assert.match(tokens, /url\('\.\.\/assets\/fonts\/silkscreen-700\.woff2'\)/);
  assert.match(tokens, /font-display: swap/);
  for (const file of [
    'assets/fonts/pixelify-sans-700.woff2', 'assets/fonts/pixelify-sans-500.woff2',
    'assets/fonts/silkscreen-700.woff2', 'assets/fonts/silkscreen-400.woff2',
    'assets/fonts/source-sans-3-400.woff2', 'assets/fonts/source-sans-3-500.woff2',
    'assets/fonts/source-sans-3-600.woff2', 'assets/fonts/jetbrains-mono-400.woff2',
    'assets/fonts/jetbrains-mono-500.woff2', 'assets/fonts/LICENSES.md',
    'assets/fonts/OFL-pixelifysans.txt', 'assets/fonts/OFL-silkscreen.txt', 'assets/fonts/OFL-sourcesans3.txt', 'assets/fonts/OFL-jetbrainsmono.txt',
    'assets/vendor/three.min.js', 'assets/vendor/THREE-LICENSE.txt',
  ]) assert.ok(fs.existsSync(path.join(SRC, file)), file);
  assert.deepEqual(fs.readdirSync(path.join(ROOT, 'assets')), ['brand'], 'brand set stays alone in desktop/assets');
});

test('motion tokens are applied from the testable module and reduced motion is honoured', () => {
  assert.ok(shell.includes('motion.cssVariables({ reducedMotion: state.prefs.reducedMotion })'));
  assert.ok(shell.includes('voxel.setReducedMotion(state.prefs.reducedMotion || prefersReducedMotion())'));
  assert.ok(shell.includes("data-reduced-motion = String(state.prefs.reducedMotion)") || shell.includes("dataset.reducedMotion = String(state.prefs.reducedMotion)"));
  assert.ok(read(path.join('styles', 'motion.css')).includes('@media (prefers-reduced-motion: reduce)'));
});

test('new copy is translated in both locales', () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(es).sort());
  for (const key of ['home.quickStart', 'discover.title', 'library.localOnly', 'create.select', 'create.configure',
    'create.review', 'editor.title', 'world.uptimeNote', 'action.preview']) {
    assert.ok(en[key] && es[key], key);
    assert.notEqual(en[key], key);
  }
});

test('library tabs carry a primary Add action and Create can pick a saved console + game + controller', () => {
  assert.ok(shell.includes("button(t(root.GCLibraryView.ADD_KEY[kind]), () => panelApi.openForm(kind), 'primary')"));
  assert.ok(html.indexOf('./views/library.js') < html.indexOf('./library-panel.js') && html.indexOf('./library-panel.js') < html.indexOf('./shell.js'));
  for (const key of ['create.pickGame', 'create.pickConsole', 'create.pickController']) assert.ok(shell.includes(`'${key}'`), key);
  assert.ok(shell.includes('view.createChoices(state.library, state.catalog)'));
  assert.ok(shell.includes('view.defaultsForGame('));
  // Favorites use the Python library's singular kind.
  assert.ok(shell.includes("request('library.favorite', { kind: 'game'"));
  // Nothing is created before Create: the library set only recomposes the read-only preview.
  assert.ok(/const recompose = \(\) => composeDraft\(\)/.test(shell));
});

test('settings navigation clicks are scoped to the rail so preference controls keep their paint epoch', () => {
  // Both the rail buttons and the content section carry data-group. A bare
  // [data-group] listener made every click inside the form navigate again,
  // leaving the accent picker's change handler stale so its checked card did
  // not follow the saved value.
  assert.ok(shell.includes("host.querySelectorAll('.settings-groups [data-group]')"));
  assert.doesNotMatch(shell, /host\.querySelectorAll\('\[data-group\]'\)/);
  assert.ok(shell.includes('doc.documentElement.dataset.accent = state.prefs.accent'));
  assert.ok(shell.includes("['lime', 'mint', 'blue', 'amber'].includes(appearance.accent)"));
});
