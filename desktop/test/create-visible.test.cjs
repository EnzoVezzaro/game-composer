// Regression: creating a sandbox in the wizard must add the returned project
// to the renderer's opened-project list immediately. Before the fix the new
// sandbox's Kiri records stayed under "Other sandboxes" until an app restart.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadRenderer, flush } = require('./helpers/mock-dom.cjs');

const SRC = path.join(__dirname, '..', 'src');
const shellSource = fs.readFileSync(path.join(SRC, 'shell.js'), 'utf8');

const OLD_PATH = '/sandboxes/gc174-acceptance/gamecomposer.yml';
const NEW_PATH = '/sandboxes/gc-create-visible/gamecomposer.yml';
const OLD_CONFIG = { name: 'Old Sandbox', services: { nes: { console: { platform: 'nes' }, game: { title: 'Old game' } } } };
const NEW_CONFIG = { name: 'Created Sandbox', services: { nes: { console: { platform: 'nes' }, game: { title: 'New game' } } } };

function record(configPath, project, service, state = 'running') {
  return {
    container: `gc-${project}-${service}`, project, instance: '1', service,
    manifest: configPath, state, url: state === 'running' ? 'http://127.0.0.1:49153/' : null,
  };
}

function bridge() {
  const calls = [];
  const kiri = [record(OLD_PATH, 'old-project-id', 'nes')];
  const desktop = {
    calls,
    kiri,
    checkRuntime: async () => ({ ok: true, version: '3.12.9', source: 'test' }),
    listTemplates: async () => [],
    openProject: async () => ({ configPath: OLD_PATH, projectId: 'old-project-id', config: OLD_CONFIG, origin: { kind: 'file' } }),
    restoreProject: async () => { throw new Error('create-visible test never restores'); },
    closeProject: async () => true,
    listSandboxes: async () => { calls.push('ls'); return kiri.map((item) => ({ ...item })); },
    runLifecycle: async () => ({ output: '' }),
    probeSandbox: async () => ({ health: 'responding' }),
    openSandboxUrl: async () => true,
  };
  return desktop;
}

const settle = async () => { for (let i = 0; i < 12; i += 1) await flush(); };

test('shell opens the project returned by sandbox.create before navigating to Worlds', () => {
  assert.match(shellSource, /manifestText: w\.manifestText, start: false/);
  assert.match(shellSource, /const created = await request\(operation, payload\);[\s\S]+await studio\.openCreatedProject\(created\);[\s\S]+await studio\.startCreatedProject\(created\.configPath\);/);
});

test('a launch failure can retry the same newly created project before Kiri lists it', async () => {
  const desktop = bridge();
  const calls = [];
  desktop.runLifecycle = async (request) => {
    if (request.operation !== 'up') return { output: '' };
    calls.push(request);
    if (calls.length === 1) throw new Error('emulator source unavailable');
    desktop.kiri.push(record(NEW_PATH, 'new-project-id', 'nes'));
    return { output: 'started' };
  };
  const { el, window } = loadRenderer(desktop);
  await settle();
  const studio = window.GCStudio;
  await studio.openCreatedProject({ configPath: NEW_PATH, projectId: 'new-project-id', config: NEW_CONFIG });
  await studio.startCreatedProject(NEW_PATH);
  assert.match(el('sandbox-error-detail').textContent, /emulator source unavailable/);
  await el('retry-action').click();
  await settle();
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1], calls[0]);
  assert.equal(studio.snapshot().instances.find(row => row.service === 'nes' && row.project === 'Created Sandbox')?.status, 'running');
});

test('a newly created sandbox joins opened projects and Worlds rows in the same session', async () => {
  const desktop = bridge();
  const { el, window } = loadRenderer(desktop);
  await settle();

  // An already-open project, as in the owner's report.
  await el('open-file').click();
  await settle();
  assert.deepEqual(Array.from(window.GCStudio.snapshot().projects, (project) => project.configPath), [OLD_PATH]);

  // Kiri now lists the freshly created sandbox. Without the fix its record
  // would stay in `others` because no new project was opened.
  desktop.kiri.push(record(NEW_PATH, 'new-project-id', 'nes'));
  const created = {
    id: 'gc-create-visible', projectId: 'new-project-id', path: '/sandboxes/gc-create-visible',
    name: 'gc-create-visible', manifestPath: NEW_PATH,
    source: { kind: 'template', templateId: '01-nes-url-homebrew' },
  };
  await window.GCStudio.openCreatedProject({
    ...created,
    configPath: created.manifestPath,
    config: NEW_CONFIG,
    origin: { kind: 'created', id: created.id },
  });
  await settle();

  const snap = window.GCStudio.snapshot();
  assert.deepEqual(Array.from(snap.projects, (project) => project.projectId), ['old-project-id', 'new-project-id']);
  assert.deepEqual(Array.from(snap.projects, (project) => project.name), ['Old Sandbox', 'Created Sandbox']);
  assert.ok(
    snap.instances.some((instance) => instance.project === 'Created Sandbox' && instance.service === 'nes'),
    'Worlds model contains a row for the new sandbox',
  );
  // Both sandboxes stay open and visible together.
  assert.equal(el('nav-sandbox-count').textContent, '2');
  assert.match(el('sandboxes-sub').textContent, /2 projects/);
  const keys = el('sandbox-rows').querySelectorAll('[data-key]').map((row) => row.dataset.key);
  assert.equal(keys.some((key) => key.startsWith(NEW_PATH)), true, 'new sandbox has a Worlds card');

  // The new card is selectable: clicking its row-select updates the selection
  // and the detail panel, without a restart.
  const newKey = `${NEW_PATH}#1#nes`;
  const select = el('sandbox-rows').querySelectorAll('.row-select')
    .find((button) => button.dataset.focusKey === `${newKey}|select`);
  assert.ok(select, 'new sandbox row has a select control');
  await select.click();
  await settle();
  assert.equal(window.GCStudio.snapshot().selected, newKey);
  assert.match(el('detail-title').textContent, /nes #1/);
});

test('openCreatedProject accepts the raw create envelope and ignores empty results', async () => {
  const desktop = bridge();
  const { window } = loadRenderer(desktop);
  await settle();
  assert.equal(await window.GCStudio.openCreatedProject(null), null);
  assert.equal(await window.GCStudio.openCreatedProject({}), null);
  const snap = await window.GCStudio.openCreatedProject({
    id: 'gc-create-visible', manifestPath: NEW_PATH, config: NEW_CONFIG,
  });
  assert.deepEqual(Array.from(snap.projects, (project) => project.configPath), [NEW_PATH]);
  assert.equal(snap.projects[0].projectId, 'gc-create-visible');
  assert.ok(snap.instances.some((instance) => instance.service === 'nes'));
});

// QA sweep 2026-11-29: the main process keeps its own open-project map. A
// created sandbox that only the renderer knew about failed every status poll,
// Logs, Stop and Down with "That project is not open in this window".
test('a created sandbox is registered with the main process via restoreProject', async () => {
  const desktop = bridge();
  const restored = [];
  desktop.restoreProject = async (configPath) => {
    restored.push({ configPath, listedFirst: desktop.calls.includes('ls') });
    return { configPath, projectId: 'new-project-id', config: { ...NEW_CONFIG, name: 'qa-sweep-tpl' }, origin: { kind: 'file' } };
  };
  const { window } = loadRenderer(desktop);
  await settle();
  desktop.kiri.push(record(NEW_PATH, 'new-project-id', 'nes'));
  desktop.calls.length = 0;
  restored.length = 0;
  const snap = await window.GCStudio.openCreatedProject({
    id: 'qa-sweep-tpl', manifestPath: NEW_PATH, config: { ...NEW_CONFIG, name: 'nes-url-homebrew' },
    origin: { kind: 'created', id: 'qa-sweep-tpl' },
  });
  assert.deepEqual(restored.map((item) => item.configPath), [NEW_PATH]);
  assert.equal(restored[0].listedFirst, true, 'the Kiri listing is refreshed first so main knows the manifest');
  const project = snap.projects.find((item) => item.configPath === NEW_PATH);
  assert.equal(project.name, 'qa-sweep-tpl', 'the name comes from the written manifest, not the template draft');
});
