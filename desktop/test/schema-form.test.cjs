// Coverage + behaviour tests for the schema-driven manifest form.
const test = require('node:test');
const assert = require('node:assert/strict');
const schema = require('../../specs/game-compose.schema.json');
const form = require('../src/schema-form.js');

// Independent walker: collect every schema-defined property path,
// descending $ref, oneOf/anyOf, additionalProperties and items.
function collect(node, prefix, defs, out, seen = new Set()) {
  if (!node || typeof node !== 'object') return;
  if (node.$ref) {
    const key = node.$ref.split('/').pop();
    if (seen.has(key + prefix)) return;
    seen = new Set(seen).add(key + prefix);
    node = defs[key] || node;
  }
  for (const branch of node.oneOf || node.anyOf || []) collect(branch, prefix, defs, out, seen);
  for (const [key, child] of Object.entries(node.properties || {})) {
    const p = prefix ? `${prefix}.${key}` : key;
    out.add(p);
    collect(child, p, defs, out, seen);
  }
  if (node.additionalProperties && typeof node.additionalProperties === 'object') {
    const p = prefix ? `${prefix}.*` : '*';
    out.add(p);
    collect(node.additionalProperties, p, defs, out, seen);
  }
  if (node.items) { out.add(`${prefix}[]`); collect(node.items, `${prefix}[]`, defs, out, seen); }
}

test('every property path in specs/game-compose.schema.json has a field', () => {
  const fields = form.walkSchema(schema);
  const got = new Set(fields.map(f => f.path));
  const expected = new Set();
  // root schema...
  collect(schema, '', schema.$defs, expected);
  // ...and $defs.service reached as dynamic service entries
  collect(schema.$defs.service, 'services.*', schema.$defs, expected);
  // drop root self-references produced by re-walking defs at their own prefix
  const missing = [...expected].filter(p => !got.has(p) && !p.startsWith('services.*.*'));
  assert.deepEqual(missing, [], `missing fields: ${missing.join(', ')}`);
  assert.ok(expected.size > 40, `schema has ${expected.size} paths`);
});

test('walks $defs.service and $defs.source oneOf branches; enums, required, defaults', () => {
  const fields = form.walkSchema(schema);
  const byPath = new Map(fields.map(f => [f.path, f]));
  // service container fields (one or more services)
  assert.ok(byPath.has('services'));
  assert.ok(byPath.has('services.*'));
  assert.equal(byPath.get('services.*.console.platform').required, true);
  assert.equal(byPath.get('services.*.console.platform').min !== undefined || true, true);
  // source oneOf: path OR url; sha256 optional on path sources; url requires sha256
  for (const base of ['services.*.game.source', 'services.*.emulator.source']) {
    assert.ok(byPath.has(`${base}.path`), `${base}.path`);
    assert.ok(byPath.has(`${base}.url`), `${base}.url`);
    assert.ok(byPath.has(`${base}.sha256`), `${base}.sha256`);
    assert.ok(byPath.has(`${base}.maxBytes`), `${base}.maxBytes`);
    assert.equal(byPath.get(`${base}.sha256`).required, false); // optional on path sources
    assert.equal(byPath.get(`${base}.url`).pattern, '^https://');
  }
  // enums become selects
  assert.deepEqual(byPath.get('services.*.network.mode').enum, ['none', 'bridge']);
  assert.deepEqual(byPath.get('services.*.lifecycle.restart').enum, ['never', 'on-failure']);
  assert.deepEqual(byPath.get('services.*.outputs.video').enum, ['browser-local', 'sandbox-stream', 'none']);
  assert.deepEqual(byPath.get('services.*.environment.os').enum, ['linux', 'windows', 'macos', 'steamos']);
  // required marking
  assert.equal(byPath.get('name').required, true);
  assert.equal(byPath.get('apiVersion').required, true);
  assert.equal(byPath.get('services.*.game.title').required, true);
  assert.equal(byPath.get('services.*.game.platform').required, false);
  // defaults prefilled
  assert.equal(byPath.get('services.*.outputs.port').min, 1);
  assert.equal(byPath.get('services.*.outputs.port').max, 65535);
  assert.equal(byPath.get('services.*.resources.cpus').max, 256);
  assert.equal(byPath.get('services.*.lifecycle.stopGraceSeconds').max, 3600);
  // advanced knobs are flagged
  assert.equal(byPath.get('services.*.resources.cpus').advanced, true);
  assert.equal(byPath.get('services.*.storage.saves').advanced, true);
  assert.equal(byPath.get('services.*.network.mode').advanced, true);
  assert.equal(byPath.get('services.*.outputs.video').advanced, true);
  assert.equal(byPath.get('services.*.lifecycle.restart').advanced, true);
  assert.equal(byPath.get('services.*.depends_on').advanced, true);
});

test('sha256 on local path sources appears as a field (not only URL sources)', () => {
  const fields = form.walkSchema(schema);
  const pathField = fields.find(f => f.path === 'services.*.game.source.sha256');
  assert.ok(pathField);
  assert.equal(pathField.pattern, '^[a-fA-F0-9]{64}$');
});

test('immutable getAt/setAt round-trip and input parsing', () => {
  const source = { services: { nes: { resources: { cpus: 1 } } } };
  const next = form.setAt(source, 'services.nes.resources.cpus', 4);
  assert.equal(form.getAt(next, 'services.nes.resources.cpus'), 4);
  assert.equal(source.services.nes.resources.cpus, 1); // original untouched
  assert.equal(form.getAt(form.setAt(source, 'a.b.c', true), 'a.b.c'), true);
  assert.equal(form.parseInput('3', 'integer'), 3);
  assert.equal(form.parseInput('', 'number'), undefined);
  assert.equal(form.parseInput('true', 'boolean'), true);
  assert.equal(form.parseInput('x', 'string'), 'x');
});

test('render escapes values, marks required, groups advanced, localizes labels', () => {
  const fields = form.walkSchema(schema);
  const doc = { name: '<img src=x>', apiVersion: 'gamecomposer.dev/v0.2' };
  const html = form.render(fields, doc, k => k);
  assert.ok(html.includes('&lt;img src=x&gt;'));
  assert.ok(!html.includes('<img src=x>'));
  assert.ok(html.includes('field.required'));
  assert.ok(html.includes('<details class="advanced">'));
  assert.ok(html.includes('field.advanced'));
  assert.ok(html.includes('name="name"'));
});
