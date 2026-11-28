// views/wizard.js — 5-step wizard reducer + renderer; nothing created on cancel.
const test = require('node:test');
const assert = require('node:assert/strict');
const wizard = require('../src/views/wizard.js');
const i18n = require('../src/i18n.js');

test('steps are Source -> Name+description -> Configure -> Manifest -> Review & Create', () => {
  assert.deepEqual(wizard.steps, ['source', 'details', 'configure', 'manifest', 'review']);
});

test('reducer: NEXT/BACK/GOTO clamped; SET merges; VALIDATION; CANCEL/RESET clear', () => {
  let s = wizard.initialState();
  assert.equal(s.step, 0);
  for (let i = 0; i < 10; i++) s = wizard.reducer(s, { type: 'NEXT' });
  assert.equal(s.step, 4); // cannot pass last step; only Create creates
  for (let i = 0; i < 10; i++) s = wizard.reducer(s, { type: 'BACK' });
  assert.equal(s.step, 0); // back always works
  s = wizard.reducer(s, { type: 'SET', key: 'name', value: 'My sandbox' });
  assert.equal(s.name, 'My sandbox');
  s = wizard.reducer(s, { type: 'VALIDATION', errors: [{ path: 'name', message: 'required' }] });
  assert.equal(s.errors.length, 1);
  s = wizard.reducer(s, { type: 'GOTO', step: 3 });
  assert.equal(s.step, 3);
  const cancelled = wizard.reducer(s, { type: 'CANCEL' });
  assert.deepEqual(cancelled, wizard.initialState()); // creates nothing
  assert.deepEqual(wizard.reducer(s, { type: 'RESET' }), wizard.initialState());
  assert.equal(wizard.reducer(s, { type: 'WHAT' }), s); // unknown action noop
});

test('render: persistent stepper, one primary action, back disabled on first step', () => {
  const t = i18n.t;
  const first = wizard.render(wizard.initialState(), t);
  assert.ok(first.includes('wizard-steps'));
  assert.ok(first.includes('aria-current="step"'));
  assert.ok(/data-action="back" disabled/.test(first));
  assert.ok(first.includes('data-action="cancel"'));
  assert.ok(first.includes('data-action="next"'));
  assert.ok(first.includes('Continue'));
  assert.ok(!first.includes('data-action="create"'));
  const last = wizard.render({ ...wizard.initialState(), step: 4 }, t);
  assert.ok(last.includes('Create')); // last step primary action creates
  // every step key localized
  for (const s of wizard.steps) assert.ok(i18n.t(`wizard.${s}`) !== `wizard.${s}`);
});

test('render escapes error paths/messages and step content', () => {
  const s = wizard.reducer(wizard.initialState(), { type: 'VALIDATION', errors: [{ path: 'name', message: '<img src=x>' }] });
  const html = wizard.render(s, i18n.t);
  assert.ok(!html.includes('<img src=x>'));
  assert.ok(html.includes('&lt;img src=x&gt;'));
});
