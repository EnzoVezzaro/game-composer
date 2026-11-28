// Purposeful motion tokens. DOM-free and UMD: the renderer can read the same
// numbers the tests assert. No entrance choreography, no scroll reveals, no
// delay in front of an error.
(function defineMotion(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (root) root.GCMotion = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  const DURATION = Object.freeze(Object.freeze({
    feedback: 120, // hover and press response
    state: 180, // status pill, selection, validation result
    panel: 220, // stage / detail panel change
    press: 90,
    error: 0, // errors are immediate, never animated in
  }));

  const EASING = Object.freeze({
    ui: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
    settle: 'cubic-bezier(0.22, 1, 0.36, 1)',
    still: 'linear',
  });

  const SCENE_LOOP_MS = 3200;

  function policy(options = {}) {
    const reducedMotion = Boolean(options.reducedMotion);
    const visible = options.visible !== false;
    return Object.freeze({ reducedMotion, visible, animate: !reducedMotion && visible });
  }

  function transitionFor(purpose, options = {}) {
    if (!Object.prototype.hasOwnProperty.call(DURATION, purpose)) {
      throw new RangeError(`Unsupported motion purpose: ${purpose}`);
    }
    const p = policy(options);
    const animate = p.animate && purpose !== 'error' && DURATION[purpose] > 0;
    return Object.freeze({
      purpose,
      durationMs: animate ? DURATION[purpose] : 0,
      easing: animate ? EASING.ui : EASING.still,
      animate,
    });
  }

  // The only loop in the system: an idle voxel stage. It stops when hidden,
  // under reduced motion, or when no instance is starting/running.
  function sceneLoop(options = {}) {
    const p = policy(options);
    const active = Boolean(options.active);
    return Object.freeze({
      animate: p.animate && active,
      cycleMs: SCENE_LOOP_MS,
      easing: EASING.still,
    });
  }

  function cssVariables(options = {}) {
    const p = policy(options);
    const ms = (value) => (p.animate ? `${value}ms` : '0ms');
    return [
      `--motion-feedback: ${ms(DURATION.feedback)}`,
      `--motion-state: ${ms(DURATION.state)}`,
      `--motion-panel: ${ms(DURATION.panel)}`,
      `--motion-press: ${ms(DURATION.press)}`,
      `--ease-ui: ${p.animate ? EASING.ui : EASING.still}`,
    ].join('; ');
  }

  return Object.freeze({ DURATION, EASING, SCENE_LOOP_MS, policy, transitionFor, sceneLoop, cssVariables });
});
