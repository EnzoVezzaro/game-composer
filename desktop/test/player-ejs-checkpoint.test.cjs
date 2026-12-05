const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { mount } = require('./helpers/player-dom.cjs');

const page = fs.readFileSync(path.join(__dirname, '../../examples/snes/image/player.html'), 'utf8');

function setup({ status: reply = 200, marker = '1', loadWorks = true, paused = false } = {}) {
  const h = mount(page);
  const calls = [];
  let state = Uint8Array.of(9, 8, 7);
  let time = 0;
  const schedule = h.window.setTimeout;
  Object.assign(h.window, {
    Uint8Array,
    AbortSignal,
    performance: { now: () => time },
    setTimeout: (fn, delay) => {
      if (delay !== 4) return schedule(fn);
      time += 1000;
      queueMicrotask(fn);
    },
    fetch: async (url, options) => {
      calls.push([url, options]);
      return {
        status: reply,
        headers: { get: () => marker },
        arrayBuffer: async () => Uint8Array.of(6, 5, 4).buffer,
      };
    },
    EJS_emulator: {
      started: true,
      paused,
      getCore: () => 'snes9x',
      play: () => { h.window.EJS_emulator.paused = false; },
      pause: () => { h.window.EJS_emulator.paused = true; },
      gameManager: {
        getState: () => state,
        loadState: (saved) => { if (loadWorks) queueMicrotask(() => { state = saved; }); },
      },
    },
  });
  const click = async (id) => {
    h.elements.get(id).click();
    await new Promise((resolve) => setImmediate(resolve));
  };
  return { h, calls, click, status: () => h.elements.get('status').textContent };
}

test('EmulatorJS Save posts state bytes for the active core and waits for persistence', async () => {
  const { calls, click, status } = setup({ status: 204 });
  await click('start');
  const saving = click('save');
  assert.doesNotMatch(status(), /^Saved/);
  await saving;
  assert.equal(status(), 'Saved · slot 1');
  const [[url, request]] = calls;
  assert.equal(url, '/checkpoint/snes9x/1');
  assert.equal(request.method, 'POST');
  assert.deepEqual(request.body, Uint8Array.of(9, 8, 7));
});

test('EmulatorJS Load confirms state readback and retains pause', async () => {
  const { h, calls, click, status } = setup({ paused: true });
  await click('start');
  await click('load');
  assert.equal(status(), 'Restored · slot 1');
  assert.equal(calls[0][1].method, 'GET');
  assert.equal(h.window.EJS_emulator.paused, true);
});

for (const [name, action, response, expected] of [
  ['missing slot', 'load', { status: 404 }, 'No checkpoint in slot 1'],
  ['failed write', 'save', { status: 500 }, 'Could not save checkpoint · slot 1'],
  ['damaged file', 'load', { status: 422 }, 'Checkpoint in slot 1 is damaged'],
  ['unconfirmed restore', 'load', { loadWorks: false }, 'Could not confirm checkpoint restore · slot 1'],
  ['legacy server', 'load', { status: 404, marker: null }, 'Checkpoint storage is unavailable. Refresh this world’s player files.'],
]) {
  test(`EmulatorJS reports ${name} without claiming success`, async () => {
    const { click, status } = setup(response);
    await click('start');
    await click(action);
    assert.equal(status(), expected);
  });
}
