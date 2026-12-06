// library-panel.js — Add / Edit / Remove for consoles, games and controllers,
// driven through a mock DOM. Every write must be one Python request with the
// fields the Python library validates; nothing is written before Save.
const test = require('node:test');
const assert = require('node:assert/strict');
const { MockElement, flush } = require('./helpers/mock-dom.cjs');
const { createLibraryPanel, KIND_FOR_ROUTE } = require('../src/library-panel.js');
const view = require('../src/views/library.js');
const i18n = require('../src/i18n.js');

MockElement.prototype.replaceWith = function replaceWith(next) {
  const parent = this.parentNode;
  if (!parent) return;
  const index = parent.children.indexOf(this);
  next.parentNode = parent;
  parent.children.splice(index, 1, next);
};
MockElement.prototype.prepend = function prepend(node) { node.parentNode = this; this.children.unshift(node); };

const CONSOLE = {
  kind: 'console', id: 'jsnes-nes', name: 'JSNES (NES)', platform: 'nes',
  manifest: { resources: { cpus: 1, memory: '256MiB' }, outputs: { port: 8080 } },
};
const PAD = {
  kind: 'controller', id: 'nes-pad', name: 'NES-style pad', gamepads: 1, buttons: ['a', 'b', 'start'],
  targets: ['south', 'east', 'west', 'start'], defaultMapping: { nes: { a: 'south', b: 'east', start: 'start' } },
};

function harness({ library = { consoles: [], games: [], controllers: [] }, responses = {} } = {}) {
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
  const button = (label, onClick, variant = '') => node('button', { type: 'button', className: `button ${variant}`.trim(), text: label, onClick });
  const calls = [];
  const routes = [];
  const panel = new MockElement('div', doc);
  const state = { catalog: [CONSOLE, PAD], library, epoch: 0 };
  const ctx = {
    node, button, t: i18n.t, state, view,
    request: async (operation, payload) => {
      calls.push({ operation, payload });
      const answer = responses[operation];
      if (answer instanceof Error) throw answer;
      return typeof answer === 'function' ? answer(payload) : (answer ?? {});
    },
    desktop: { pickRom: async () => '/home/me/roms/green.nes' },
    base: (children) => { panel.replaceChildren(...children.filter(Boolean)); return panel; },
    pageHead: (title, lede) => node('div', { className: 'page-head' }, [node('h1', { text: title }), node('p', { text: lede })]),
    noticeLine: () => node('p', { className: 'status-line' }),
    setNotice: (message) => { ctx.notice = message; },
    describe: (error) => ({ message: error.message }),
    navigate: (route, options) => routes.push({ route, options }),
    loadCatalog: async () => state.catalog,
  };
  const find = (selector) => panel.querySelector(selector);
  const submit = async () => { await find('form').dispatch('submit'); await flush(); };
  return { panel: createLibraryPanel(ctx), ctx, calls, routes, find, submit, node, state };
}

test('route kinds match the Python library sections', () => {
  assert.deepEqual({ ...KIND_FOR_ROUTE }, { consoles: 'console', games: 'game', controllers: 'controller' });
});

test('Add console saves a configuration from the registry console list with schema settings', async () => {
  i18n.setLocale('en');
  const h = harness();
  await h.panel.openForm('consoles');
  assert.equal(h.find('h1').textContent, 'Add console');
  assert.equal(h.find('[name="memory"]').value, '256MiB', 'defaults come from the registry console manifest');
  h.find('[name="name"]').value = 'Living-room NES';
  h.find('[name="cpus"]').value = '2';
  await h.submit();
  assert.deepEqual(h.calls, [{ operation: 'library.addConsole', payload: {
    baseId: 'jsnes-nes', name: 'Living-room NES', settings: { cpus: '2', memory: '256MiB', port: '8080', network: 'bridge' },
  } }]);
  assert.equal(h.routes.at(-1).route, 'consoles');
  assert.equal(h.ctx.notice, 'Saved to your library');
});

test('Add console refuses invalid settings before any request', async () => {
  const h = harness();
  await h.panel.openForm('consoles');
  h.find('[name="memory"]').value = 'lots';
  h.find('[name="port"]').value = '70000';
  await h.submit();
  assert.equal(h.calls.length, 0);
  const shown = h.find('.form-errors').textContent;
  assert.match(shown, /Memory looks like/);
  assert.match(shown, /Port is a whole number/);
});

test('Python errors are shown in the form and nothing navigates away', async () => {
  const h = harness({ responses: { 'library.addConsole': new Error('memory must look like 256MiB or 1GiB') } });
  await h.panel.openForm('consoles');
  await h.submit();
  assert.match(h.find('.form-errors').textContent, /memory must look like/);
  assert.equal(h.routes.length, 0);
});

test('Edit console sends library.updateItem for the saved configuration', async () => {
  const saved = { id: 'console-abcd1234', source: 'config', name: 'Big NES', baseId: 'jsnes-nes', settings: { memory: '1GiB' } };
  const h = harness({ library: { consoles: [saved], games: [], controllers: [] } });
  await h.panel.openForm('consoles', saved.id);
  assert.equal(h.find('h1').textContent, 'Edit console');
  assert.equal(h.find('[name="memory"]').value, '1GiB');
  await h.submit();
  assert.equal(h.calls[0].operation, 'library.updateItem');
  assert.equal(h.calls[0].payload.kind, 'console');
  assert.equal(h.calls[0].payload.id, saved.id);
  assert.equal(h.calls[0].payload.fields.name, 'Big NES');
});

test('Add controller saves type, gamepads and the per-button mapping', async () => {
  const h = harness();
  await h.panel.openForm('controllers');
  const a = h.find('[data-button="a"]');
  assert.equal(a.value, 'south', 'mapping starts from the controller default');
  a.value = 'west';
  h.find('[data-button="start"]').value = '';
  h.find('[name="gamepads"]').value = '2';
  await h.submit();
  assert.deepEqual(h.calls, [{ operation: 'library.addController', payload: {
    baseId: 'nes-pad', name: 'NES-style pad', gamepads: 2, mapping: { a: 'west', b: 'east' },
  } }]);
});

test('Add game picks a file from this computer, detects the console, then hashes it via Python', async () => {
  const h = harness({ responses: {
    'library.detectLocalGame': { title: 'green', consoles: [{ id: 'console-abcd1234', source: 'config', name: 'My NES' }, CONSOLE] },
  } });
  await h.panel.openForm('games');
  await h.find('[data-action="pick-rom"]').click();
  await flush();
  assert.equal(h.find('[name="path"]').value, '/home/me/roms/green.nes');
  assert.equal(h.find('[name="name"]').value, 'green');
  assert.equal(h.find('select').value, 'console-abcd1234', 'saved console for this platform is preselected');
  await h.submit();
  assert.deepEqual(h.calls.at(-1), { operation: 'library.addLocalGame', payload: {
    path: '/home/me/roms/green.nes', title: 'green', consoleId: 'console-abcd1234', notes: '',
  } });
});

test('A ZIP selects a compatible console for its inner ROM', async () => {
  const SNES = { kind: 'console', id: 'snes-core', name: 'SNES core', platform: 'snes' };
  const h = harness({ responses: { 'library.detectLocalGame': { title: 'Uwol', archive: true, consoles: [SNES] } } });
  h.state.catalog.push(SNES);
  await h.panel.openForm('games');
  h.find('select').value = CONSOLE.id;
  const input = h.find('[name="path"]');
  input.value = '/home/me/roms/uwol.zip';
  await input.dispatch('change');
  await flush();
  assert.equal(h.find('select').value, SNES.id);
  assert.equal(h.find('[name="name"]').value, 'Uwol');
  await h.submit();
  assert.equal(h.calls.at(-1).payload.consoleId, SNES.id);
});

test('Add game without a file asks for one and sends nothing', async () => {
  const h = harness();
  await h.panel.openForm('games');
  await h.submit();
  assert.equal(h.calls.length, 0);
  assert.match(h.find('.form-errors').textContent, /Choose a game file/);
});

test('Edit game renames it with the Python field name (name, not title)', async () => {
  const game = { id: 'local-1', source: 'local', name: 'Green', consoleId: 'jsnes-nes', notes: '' };
  const h = harness({ library: { consoles: [], games: [game], controllers: [] } });
  await h.panel.openForm('games', game.id);
  assert.equal(h.find('[data-action="pick-rom"]'), null, 'the stored file is not replaced on edit');
  h.find('[name="name"]').value = 'Green 2';
  await h.submit();
  assert.deepEqual(h.calls, [{ operation: 'library.updateItem', payload: {
    kind: 'game', id: 'local-1', fields: { name: 'Green 2', consoleId: 'jsnes-nes', notes: '' },
  } }]);
});

test('Remove asks once more, then removes with the singular kind and re-renders', async () => {
  const h = harness();
  const grid = h.node('div');
  const remove = h.node('button', { dataset: { action: 'remove', id: 'controller-1' }, text: 'Remove' });
  grid.append(remove);
  let rerendered = 0;
  h.panel.bind(grid, 'controllers', async () => { rerendered += 1; });
  await remove.click();
  assert.equal(h.calls.length, 0);
  assert.equal(remove.textContent, 'Click again to remove');
  await remove.click();
  assert.deepEqual(h.calls, [{ operation: 'library.remove', payload: { kind: 'controller', id: 'controller-1' } }]);
  assert.equal(rerendered, 1);
});

test('Add buttons in the grid open the matching form', async () => {
  const h = harness();
  const grid = h.node('div');
  const add = h.node('button', { dataset: { action: 'add' } });
  grid.append(add);
  h.panel.bind(grid, 'controllers', async () => {});
  await add.click();
  await flush();
  assert.equal(h.find('h1').textContent, 'Add controller');
});

test('an unknown id returns to the tab instead of opening an empty edit form', async () => {
  const h = harness();
  await h.panel.openForm('consoles', 'gone');
  assert.equal(h.routes.at(-1).route, 'consoles');
});

test('Spanish copy is used for the forms', async () => {
  i18n.setLocale('es');
  try {
    const h = harness();
    await h.panel.openForm('controllers');
    assert.equal(h.find('h1').textContent, 'Añadir mando');
  } finally { i18n.setLocale('en'); }
});

// QA sweep 2026-11-29: the confirm step changed only the visible text; screen
// readers still heard "Remove <name>" and never learned a second click removes it.
test('Remove confirm step is announced through the accessible name too', async () => {
  const h = harness();
  const grid = h.node('div');
  const remove = h.node('button', { dataset: { action: 'remove', id: 'controller-1', name: 'QA Pad' }, text: 'Remove', 'aria-label': 'Remove QA Pad' });
  grid.append(remove);
  h.panel.bind(grid, 'controllers', async () => {});
  await remove.click();
  assert.equal(remove.getAttribute('aria-label'), 'Click again to remove QA Pad');
  assert.equal(view.render({ controllers: [{ id: 'p', name: 'QA Pad', source: 'config' }] }, 'controllers', i18n.t).includes('data-name="QA Pad"'), true);
});
