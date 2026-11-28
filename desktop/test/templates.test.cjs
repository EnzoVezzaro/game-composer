const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { parseTemplateCatalogue, listTemplates, resolveTemplate, titleFromId } = require('../src/templates.cjs');

const ROOT = path.resolve(__dirname, '../..');

test('the real catalogue lists all 10 templates with name, description and an existing manifest', () => {
  const templates = listTemplates(ROOT);
  assert.equal(templates.length, 10);
  assert.deepEqual(templates.map((t) => t.number), ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10']);
  for (const template of templates) {
    assert.ok(template.title.length > 0);
    assert.ok(template.description.length > 0);
    assert.ok(fs.existsSync(template.configPath), template.configPath);
  }
  const duo = templates.find((t) => t.id === '10-console-duo');
  assert.equal(duo.title, 'Console Duo');
  assert.equal(duo.description, 'Two sandboxes in one manifest (NES + SNES, dependency ordered)');
  assert.deepEqual([...duo.platforms], ['NES', 'SNES']);
  assert.deepEqual([...templates[0].platforms], ['NES']);
  assert.deepEqual([...templates[5].platforms], ['SNES']);
  assert.equal(templates[4].title, 'NES Local Asset Player');
});

test('parser ignores header, separator and malformed rows and strips backticks', () => {
  const rows = parseTemplateCatalogue([
    '| # | Template | Showcases |',
    '|---|---|---|',
    '| 01 | `01-nes-url-homebrew` | Uses `jsnes` |',
    '| xx | `../escape` | bad |',
    'not a table',
  ].join('\n'));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].description, 'Uses jsnes');
  assert.equal(rows[0].title, 'NES URL Homebrew');
});

test('titles are readable', () => {
  assert.equal(titleFromId('08-snes-six-button'), 'SNES Six Button');
});

test('only listed template ids resolve; paths and unknown ids are refused', () => {
  assert.equal(resolveTemplate(ROOT, '02-nes-local-homebrew').id, '02-nes-local-homebrew');
  assert.throws(() => resolveTemplate(ROOT, '../../etc'), /Choose a template from the list/);
  assert.throws(() => resolveTemplate(ROOT, '99-missing'), /not in templates\/README\.md/);
  assert.throws(() => resolveTemplate(ROOT, 42), /Choose a template/);
});

test('rows whose manifest is missing are dropped and an unreadable catalogue says where it looked', () => {
  const readFile = () => '| 01 | `01-a` | one |\n| 02 | `02-b` | two |';
  const list = listTemplates('/r', { readFile, exists: (file) => file.includes('01-a') });
  assert.deepEqual(list.map((t) => t.id), ['01-a']);
  assert.throws(() => listTemplates('/r', { readFile: () => { throw new Error('ENOENT'); } }), /could not be read from \/r\/templates/);
});
