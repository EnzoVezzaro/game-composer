// QA sweep 2026-11-29: Create wizard regressions found by walking the app.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const flow = require('../src/create-flow.js');

const SRC = path.join(__dirname, '..', 'src');
const shell = fs.readFileSync(path.join(SRC, 'shell.js'), 'utf8');
const html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');

test('a template draft carries the sandbox name the person typed, without mutating the template', () => {
  const template = Object.freeze({ apiVersion: 'gamecomposer.dev/v0.2', name: 'nes-url-homebrew', services: { nes: {} } });
  const named = flow.withSandboxName(template, 'qa-sweep-tpl');
  assert.equal(named.name, 'qa-sweep-tpl');
  assert.equal(template.name, 'nes-url-homebrew');
  assert.deepEqual(named.services, template.services);
  assert.equal(flow.withSandboxName(template, ''), template, 'no slug keeps the draft as is');
  assert.equal(flow.withSandboxName(null, 'x'), null);
});

test('the template source is only marked chosen once a template is picked', () => {
  assert.equal(flow.sourcePressed({ type: 'template' }, 'template'), false);
  assert.equal(flow.sourcePressed({ type: 'template', id: '01-nes-url-homebrew' }, 'template'), true);
  assert.equal(flow.sourcePressed({ type: 'local' }, 'local'), true);
  assert.equal(flow.sourcePressed({ type: 'local' }, 'template'), false);
});

test('review rows name catalog entries instead of raw ids', () => {
  const catalog = [{ kind: 'console', id: 'jsnes-nes', name: 'JSNES (NES)' }];
  const library = { controllers: [{ id: 'controller-80c45e91', name: 'QA Pad' }] };
  assert.equal(flow.entryName('jsnes-nes', catalog, library), 'JSNES (NES)');
  assert.equal(flow.entryName('controller-80c45e91', catalog, library), 'QA Pad');
  assert.equal(flow.entryName('unknown-id', catalog, library), 'unknown-id');
  assert.equal(flow.entryName('', catalog, library), '');
});

test('shell wires the create-flow fixes', () => {
  assert.ok(html.indexOf('create-flow.js') > -1 && html.indexOf('create-flow.js') < html.indexOf('shell.js'), 'module loads before shell.js');
  // The template draft is renamed and re-dumped so Configure/Review match what Create writes.
  assert.match(shell, /flow\.withSandboxName\(parsed\.document, check\?\.slug/);
  // A missing name points at the field, not a bare "Required" far away.
  assert.match(shell, /t\('create\.nameRequired'\)/);
  assert.match(shell, /focusWizardName\(\)/);
  // A notice from an earlier attempt never follows the person to the next stage.
  assert.match(shell, /w\.stage = 1;\s*setNotice\(''\);/);
  assert.match(shell, /w\.stage = 2;\s*setNotice\(''\);/);
  // Next/Create cannot run twice while Python or Kiri is working.
  assert.match(shell, /if \(!w \|\| w\.busy\) return;/);
  assert.match(shell, /w\.busy = true;/);
  // navigate({ keepNotice }) keeps the message (e.g. "Sandbox created") instead of clearing it.
  assert.match(shell, /if \(!options\.keepNotice\) \{ state\.notice = ''; setNotice\(''\); \}/);
  // The Local ROM controller picker is labelled "Controller", not with a help note.
  assert.doesNotMatch(shell, /picker\('library\.controllersNote'/);
  // Review shows the validation state under its own label.
  assert.match(shell, /\[t\('create\.validation'\), w\.validation/);
});
