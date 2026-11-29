// i18n: English + Spanish, one table, no hard-coded copy in owned modules.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const en = require('../src/i18n/en.js');
const es = require('../src/i18n/es.js');
const i18n = require('../src/i18n.js');

const SRC = path.join(__dirname, '..', 'src');

function jsFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return jsFiles(full);
    return entry.name.endsWith('.js') ? [full] : [];
  });
}

test('English and Spanish dictionaries have identical key sets', () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(es).sort());
  assert.ok(Object.keys(en).length > 50);
});

test('every literal t(...) key used in desktop/src/**/*.js exists in both tables', () => {
  const used = new Set();
  const re = /\bt\(\s*'([a-zA-Z0-9._-]+)'/g;
  for (const file of jsFiles(SRC)) {
    const text = fs.readFileSync(file, 'utf8');
    let m; while ((m = re.exec(text))) used.add(m[1]);
  }
  assert.ok(used.size > 0);
  const missing = [...used].filter(key => !(key in en) || !(key in es));
  assert.deepEqual(missing, [], `missing keys: ${missing.join(', ')}`);
});

test('setLocale switches language; t interpolates params; falls back to key', () => {
  i18n.setLocale('en');
  assert.equal(i18n.t('notice.missingFile', { path: 'rom.nes' }), 'File needed on the other machine: rom.nes');
  i18n.setLocale('es');
  assert.equal(i18n.t('notice.missingFile', { path: 'rom.nes' }), 'Archivo necesario en otro equipo: rom.nes');
  assert.equal(i18n.getLocale(), 'es');
  assert.equal(i18n.t('definitely.missing.key'), 'definitely.missing.key');
  assert.throws(() => i18n.setLocale('fr'), RangeError);
  i18n.setLocale('en');
});

test('Spanish is a complete translation (no English leftovers in structure)', () => {
  for (const key of Object.keys(en)) {
    assert.equal(typeof es[key], 'string', `es.${key}`);
    assert.ok(es[key].length > 0, `es.${key} empty`);
  }
});

// QA sweep 2026-11-29: in Spanish, Worlds and Studio home still showed English
// counts, notices and status words because renderer.js used plain literals.
test('every literal tr(...) key in renderer.js exists in both tables and is translated', () => {
  const text = fs.readFileSync(path.join(SRC, 'renderer.js'), 'utf8');
  const used = new Set();
  const re = /\b(?:tr|opNotice)\(\s*'([a-zA-Z0-9._-]+)'/g;
  let m; while ((m = re.exec(text))) used.add(m[1]);
  for (const key of ['crumb.noProject', 'home.projectsOpen', 'worlds.projectClosed', 'worlds.opFinished', 'worlds.projectsInstances', 'worlds.logsNoContainer']) {
    assert.ok(used.has(key), `renderer uses ${key}`);
    assert.notEqual(es[key], en[key], `${key} is translated`);
  }
  const missing = [...used].filter((key) => !(key in en) || !(key in es));
  assert.deepEqual(missing, [], `missing keys: ${missing.join(', ')}`);
  // Restart reports "Restart finished", not its second half ("Up finished").
  assert.match(text, /opNotice\('worlds\.opFinished', 'restart'/);
  // After Remove containers the old log tail is hidden with the container.
  assert.match(text, /const hasLogs = Boolean\(row\.logs\) && Boolean\(row\.container\);/);
});
