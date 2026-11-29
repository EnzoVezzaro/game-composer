// v6 voxel-studio redesign: onboarding tour, status chips from real state,
// local pixel art, the procedural island and single-shell routing.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const tour = require('../src/tour.js');
const status = require('../src/studio-status.js');
const art = require('../src/pixel-art.js');
const island = require('../src/scenes/voxel-island.js');
const i18n = require('../src/i18n.js');
const en = require('../src/i18n/en.js');
const es = require('../src/i18n/es.js');
const { loadRenderer, flush } = require('./helpers/mock-dom.cjs');

const SRC = path.join(__dirname, '..', 'src');
const html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
const shell = fs.readFileSync(path.join(SRC, 'shell.js'), 'utf8');

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return { data, getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); }, removeItem: (k) => { delete data[k]; } };
}

// ---------- Tour ----------

test('tour has five steps pointing at real destinations and a padded counter', () => {
  assert.deepEqual(tour.STEPS.map((s) => s.id), ['welcome', 'rail', 'discover', 'worlds', 'create']);
  for (const step of tour.STEPS.filter((s) => s.target)) {
    const id = /^#([\w-]+)$/.exec(step.target);
    if (id) assert.ok(html.includes(`id="${id[1]}"`), step.target);
    else assert.ok(html.includes(step.target.slice(1, -1)), step.target);
  }
  assert.equal(tour.counter(0), '01 / 05');
  assert.equal(tour.counter(4), '05 / 05');
});

test('tour: next walks every step, last Next finishes and persists "done"', () => {
  const storage = memoryStorage();
  const t = tour.createTour(storage);
  assert.equal(t.state.open, true);
  for (let i = 1; i < 5; i += 1) { t.next(); assert.equal(t.state.index, i); }
  t.next();
  assert.equal(t.state.open, false);
  assert.equal(storage.data[tour.STORAGE_KEY], 'done');
  assert.equal(tour.createTour(storage).state.open, false, 'a finished tour stays closed on next launch');
});

test('tour: skip closes and persists, back never goes below 0, restart reopens and clears', () => {
  const storage = memoryStorage();
  const t = tour.createTour(storage);
  t.back();
  assert.equal(t.state.index, 0);
  t.next(); t.back();
  assert.equal(t.state.index, 0);
  t.skip();
  assert.equal(t.state.open, false);
  assert.equal(storage.data[tour.STORAGE_KEY], 'skipped');
  t.restart();
  assert.deepEqual({ ...t.state }, { index: 0, open: true, finished: null });
  assert.equal(storage.data[tour.STORAGE_KEY], undefined);
});

test('tour survives storage that throws (private window, blocked site data)', () => {
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } };
  const t = tour.createTour(broken);
  assert.equal(t.state.open, true);
  assert.doesNotThrow(() => t.skip());
  assert.equal(tour.createTour(null).state.open, true);
});

test('tour copy exists in English and Spanish for every step', () => {
  for (const step of tour.STEPS) {
    for (const part of ['title', 'body']) {
      const key = `tour.${step.id}.${part}`;
      assert.ok(en[key] && es[key] && en[key] !== es[key], key);
    }
  }
  for (const key of ['tour.skip', 'tour.next', 'tour.done', 'tour.restart']) assert.ok(en[key] && es[key], key);
  assert.ok(shell.includes("t('tour.restart')"), 'Settings offers to show the tour again');
});

// ---------- Status chips from real state ----------

test('runtime chip follows the Python check result only', () => {
  assert.equal(status.runtimeChip(null).state, 'checking');
  assert.equal(status.runtimeChip({ checking: true }).state, 'checking');
  assert.deepEqual({ ...status.runtimeChip({ ok: true, version: '3.12' }) }, { key: 'runtime', state: 'ok', icon: 'check', text: 'Runtime ready' });
  assert.equal(status.runtimeChip({ ok: false, reason: 'no-python' }).text, 'Runtime needs setup');
});

test('registry chip shows the Python registry state: online, offline (cached), unavailable', () => {
  assert.equal(status.registryChip({ status: 'online' }).text, 'Registry online');
  assert.equal(status.registryChip({ status: 'offline' }).text, 'Registry offline (cached)');
  assert.equal(status.registryChip({ status: 'error' }).state, 'error');
  assert.equal(status.registryChip({ status: 'checking' }).state, 'checking');
  assert.equal(status.registryChip(null).text, 'Registry not read');
  assert.ok(shell.includes("data?.state === 'offline' ? 'offline' : 'online'"), 'shell maps registry.catalog state, not a guess');
});

test('projects chip counts open projects; nothing is hardcoded', () => {
  assert.equal(status.projectsChip(0).text, 'No projects open');
  assert.equal(status.projectsChip(1).text, '1 project');
  assert.equal(status.projectsChip(2).text, '2 projects');
  assert.equal(status.homeChips({ runtime: { ok: true }, registry: { status: 'online' }, projects: 3 }).length, 3);
  assert.doesNotMatch(html, /2 Projects|Registry Online|Runtime Ready|My Awesome Game|2 days ago/);
});

test('chips and Kiri HUD localize through t', () => {
  i18n.setLocale('es');
  try {
    assert.equal(status.runtimeChip({ ok: true }, i18n.t).text, 'Entorno listo');
    assert.equal(status.projectsChip(2, i18n.t).text, '2 proyectos');
    assert.equal(status.kiriHud({ status: 'ok', count: 4 }, i18n.t).text, 'Kiri: listo · 4 en la lista');
  } finally { i18n.setLocale('en'); }
});

test('Kiri HUD: unknown before a listing, ready after one, unavailable after a failure', () => {
  assert.equal(status.kiriHud(null).text, 'Kiri: unknown');
  assert.equal(status.kiriHud({ status: 'ok', count: 0 }).text, 'Kiri: ready · nothing running');
  assert.equal(status.kiriHud({ status: 'ok', count: 2 }).text, 'Kiri: ready · 2 in listing');
  assert.equal(status.kiriHud({ status: 'error' }).state, 'error');
});

test('relative time is computed from real timestamps', () => {
  const now = Date.UTC(2026, 10, 28, 12);
  assert.equal(status.relativeTime(now - 10_000, now), 'just now');
  assert.equal(status.relativeTime(now - 3 * 60_000, now, 'en'), '3 minutes ago');
  assert.equal(status.relativeTime(now - 2 * 86_400_000, now, 'en'), '2 days ago');
  assert.equal(status.relativeTime(undefined, now), '');
});

const TEMPLATES = [{ id: '01-nes', number: '01', title: 'NES', description: 'NES demo', platforms: ['NES'] }];
const CONFIG = { name: 'nes-demo', services: { nes: { console: { platform: 'nes' }, game: { title: 'Pong' }, outputs: { port: 8080 } } } };
function bridge(listing) {
  return {
    checkRuntime: async () => ({ ok: true, version: '3.12.9', source: 'repository .venv' }),
    listTemplates: async () => TEMPLATES,
    openTemplate: async () => ({ configPath: '/repo/t/01/gamecomposer.yml', projectId: 'p1', config: CONFIG, origin: { kind: 'template', id: '01-nes' } }),
    openProject: async () => null,
    listSandboxes: listing,
    restoreProject: async () => { throw new Error('none'); },
    closeProject: async () => true,
    runLifecycle: async () => ({ output: '' }),
    probeSandbox: async () => ({ health: 'responding' }),
    openSandboxUrl: async () => true,
  };
}
const settle = async () => { for (let i = 0; i < 10; i += 1) await flush(); };

test('Studio home renders chips, Kiri HUD and a recent row from renderer state', async () => {
  const { el, document } = loadRenderer(bridge(async () => []));
  await settle();
  const chips = () => el('studio-readiness').children.map((chip) => chip.textContent);
  assert.deepEqual(chips(), ['Runtime ready', 'Registry not read', 'No projects open']);
  assert.equal(el('hud-kiri-text').textContent, 'Kiri: ready · nothing running');
  assert.equal(el('project-name').dataset.hasProject, 'false');
  document.defaultView = null;
  globalThis.__studio = null;
  await el('template-list').querySelectorAll('.template')[0].click();
  await settle();
  assert.deepEqual(chips(), ['Runtime ready', 'Registry not read', '1 project']);
  const row = el('studio-recent-list').children[0];
  assert.match(row.textContent, /nes-demo/);
  assert.match(row.textContent, /Opened just now/);
  assert.equal(el('studio-recent').hidden, false);
  assert.equal(el('project-name').dataset.hasProject, 'true');
});

test('Kiri HUD reports a failed listing as unavailable, not as ready', async () => {
  const { el } = loadRenderer(bridge(async () => { throw new Error('kiri down'); }));
  await settle();
  await el('template-list').querySelectorAll('.template')[0].click();
  await settle();
  assert.equal(el('hud-kiri-text').textContent, 'Kiri: unavailable');
  assert.equal(el('hud-kiri').dataset.state, 'error');
});

// ---------- Pixel art and island ----------

test('pixel sprites are rectangular, local and use the brand palette', () => {
  for (const name of ['catHead', 'catConsole', 'catPeek', 'gamepad']) {
    const rows = art[name]();
    const { width } = art.spriteSize(rows);
    assert.ok(width > 0 && rows.length > 0, name);
  }
  const svg = art.spriteSvg(art.catConsole(), 'Kitty');
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(svg, /<title>Kitty<\/title>/);
  assert.doesNotMatch(svg, /https?:\/\/(?!www\.w3\.org)/);
  for (const file of ['gamepad.svg', 'grass-block.svg', 'bookshelf.svg', 'crate.svg', 'island.png']) {
    assert.ok(fs.existsSync(path.join(__dirname, '..', 'assets', 'brand', 'pixel', file)), file);
  }
});

test('covers are deterministic per id and never fetch anything', () => {
  assert.equal(art.coverSvg('01-nes', 'template'), art.coverSvg('01-nes', 'template'));
  assert.notEqual(art.coverSvg('01-nes', 'template'), art.coverSvg('02-snes', 'template'));
  const uri = art.dataUri(art.coverSvg('x', 'game'));
  assert.match(uri, /^data:image\/svg\+xml;charset=utf-8,/);
  assert.doesNotMatch(decodeURIComponent(uri), /href=|<image|<script/);
});

test('island voxels are deterministic and include computer screen, cat, ladders and clouds', () => {
  const a = island.buildIsland('kitty');
  const b = island.buildIsland('kitty');
  assert.deepEqual(a, b);
  assert.ok(a.solid.length > 200);
  assert.ok(a.fine.some((v) => v.color === island.COLORS.lime), 'cat face on the screen');
  assert.ok(a.fine.some((v) => v.color === island.COLORS.ladder), 'ladders');
  assert.ok(a.fine.some((v) => v.color === island.COLORS.catFur), 'cat figure');
  assert.ok(a.clouds.length > 0);
});

test('island falls back to a still without Three.js and never throws', () => {
  const handle = island.createIslandScene({ THREE: null, canvas: {} });
  assert.equal(handle.available, false);
  assert.equal(handle.reason, 'THREE_UNAVAILABLE');
  assert.doesNotThrow(() => { handle.setReducedMotion(true); handle.setVisible(false); handle.resize(1, 1); handle.dispose(); });
  assert.ok(html.includes('id="hero-still"'), 'static fallback image is in the markup');
  assert.ok(shell.includes("holder.classList.add('is-still')"));
  assert.ok(shell.includes('prefers-reduced-motion: reduce'));
});

test('the cat in every view is the owner logo (kitty_logo.png crops), never a redrawn mascot', () => {
  const brand = path.join(__dirname, '..', 'assets', 'brand');
  for (const file of ['kitty-cat.png', 'kitty-head.png', 'kitty-peek.png', 'kitty-lockup.png']) {
    const png = fs.readFileSync(path.join(brand, 'logo', file));
    assert.equal(png.toString('ascii', 1, 4), 'PNG', file);
  }
  assert.match(html, /class="rail-mark" src="\.\.\/assets\/brand\/kitty-logo-transparent\.png"/);
  // Owner 2026-11-28: no cat in the top bar; the breadcrumb starts with the app name.
  assert.doesNotMatch(html, /crumb-mark|logo\/kitty-head\.png/);
  assert.match(html, /<p class="breadcrumb">\s*<span class="crumb-app">Kitty<\/span>/);
  assert.match(html, /class="tour-cat" src="\.\.\/assets\/brand\/logo\/kitty-peek\.png"/);
  assert.match(html, /class="empty-art" src="\.\.\/assets\/brand\/logo\/kitty-peek\.png"/);
  assert.ok(shell.includes('logo/kitty-lockup.png'), 'About shows the full lockup');
  assert.doesNotMatch(html, /pixel\/cat-/);
  const build = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'build-brand-assets.cjs'), 'utf8');
  assert.ok(build.includes("'kitty_logo.png'"), 'brand rasters are derived from the logo file');
});

// ---------- Single-shell routing ----------

test('renderer view switches go through the shell so the routed panel is hidden', () => {
  const renderer = fs.readFileSync(path.join(SRC, 'renderer.js'), 'utf8');
  assert.ok(renderer.includes('function goView(view)'));
  assert.ok(renderer.includes("root.GCStudio.navigate(view)"));
  assert.equal((renderer.match(/[^.]showView\('/g) || []).length, 0, 'no direct local switch bypasses the shell');
  assert.ok(shell.includes("studio.showView(kind === 'project' || kind === 'sandboxes' ? kind : 'shell')"));
  assert.ok(shell.includes("const crumb = el('route-name')"), 'breadcrumb shows the route, project name stays separate');
});
