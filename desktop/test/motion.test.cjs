const test = require('node:test');
const assert = require('node:assert/strict');
const motion = require('../src/motion.js');

test('transition tokens are short, named by purpose, and immediate for errors', () => {
  assert.equal(motion.DURATION.feedback, 120);
  assert.equal(motion.DURATION.state, 180);
  assert.equal(motion.DURATION.panel, 220);
  assert.equal(motion.DURATION.error, 0);

  const normal = motion.transitionFor('state');
  assert.equal(normal.durationMs, 180);
  assert.equal(normal.animate, true);
  assert.equal(normal.easing, motion.EASING.ui);
  assert.ok(Object.isFrozen(normal));

  const reduced = motion.transitionFor('state', { reducedMotion: true });
  assert.equal(reduced.durationMs, 0);
  assert.equal(reduced.animate, false);
  assert.equal(reduced.easing, motion.EASING.still);

  assert.equal(motion.transitionFor('state', { visible: false }).durationMs, 0);
  assert.equal(motion.transitionFor('error').durationMs, 0, 'an error never waits for animation');
  assert.throws(() => motion.transitionFor('scroll-reveal'), /Unsupported motion purpose/);
});

test('scene loop runs only for visible, active, non-reduced stages', () => {
  assert.equal(motion.sceneLoop({ active: true, visible: true }).animate, true);
  assert.equal(motion.sceneLoop({ active: true, visible: true }).cycleMs, 3200);
  assert.equal(motion.sceneLoop({ active: true, reducedMotion: true }).animate, false);
  assert.equal(motion.sceneLoop({ active: true, visible: false }).animate, false);
  assert.equal(motion.sceneLoop({ active: false }).animate, false);
});

test('cssVariables mirrors the policy and contains no entrance choreography', () => {
  const normal = motion.cssVariables();
  assert.match(normal, /--motion-state: 180ms/);
  assert.match(normal, /--ease-ui: cubic-bezier\(0\.2, 0\.8, 0\.2, 1\)/);
  const reduced = motion.cssVariables({ reducedMotion: true });
  assert.match(reduced, /--motion-state: 0ms/);
  assert.match(reduced, /--motion-panel: 0ms/);
  assert.ok(!normal.includes('delay'));
});
