// Onboarding tour: five steps that point at real destinations. Pure state
// machine (UMD) plus an injectable storage adapter, so the order, the
// counter, Skip and completion are tested in Node. The DOM binding lives in
// shell.js. The tour only explains; it never navigates or creates anything.
(function defineTour(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (root) root.GCTour = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  const STORAGE_KEY = 'kitty.tour.v1';
  const STEPS = Object.freeze([
    Object.freeze({ id: 'welcome', target: null }),
    Object.freeze({ id: 'rail', target: '#rail-nav' }),
    Object.freeze({ id: 'discover', target: '[data-route="registry"]' }),
    Object.freeze({ id: 'worlds', target: '#nav-sandboxes' }),
    Object.freeze({ id: 'create', target: '#quick-create' }),
  ]);

  function initialState(stored) {
    const finished = stored === 'done' || stored === 'skipped';
    return Object.freeze({ index: 0, open: !finished, finished: finished ? stored : null });
  }

  function reduce(state, action) {
    const last = STEPS.length - 1;
    switch (action && action.type) {
      case 'next':
        if (!state.open) return state;
        if (state.index >= last) return Object.freeze({ index: last, open: false, finished: 'done' });
        return Object.freeze({ ...state, index: state.index + 1 });
      case 'back':
        if (!state.open || state.index === 0) return state;
        return Object.freeze({ ...state, index: state.index - 1 });
      case 'skip':
        return Object.freeze({ ...state, open: false, finished: 'skipped' });
      case 'restart':
        return Object.freeze({ index: 0, open: true, finished: null });
      default:
        return state;
    }
  }

  // "01 / 05", zero-padded like the reference counter.
  function counter(index, total = STEPS.length) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(index + 1)} / ${pad(total)}`;
  }

  // localStorage can be missing or throw (sandboxed preview, cleared data);
  // the tour then simply shows again, which is the safe default.
  function storage(backend) {
    return Object.freeze({
      read() { try { return backend ? backend.getItem(STORAGE_KEY) : null; } catch { return null; } },
      write(value) { try { if (backend) { if (value) backend.setItem(STORAGE_KEY, value); else backend.removeItem(STORAGE_KEY); } } catch { /* not persisted */ } },
    });
  }

  function createTour(backend) {
    const store = storage(backend);
    let state = initialState(store.read());
    const listeners = new Set();
    const emit = () => listeners.forEach((listener) => listener(state));
    const dispatch = (action) => {
      const next = reduce(state, action);
      if (next === state) return state;
      state = next;
      if (state.finished) store.write(state.finished);
      if (action.type === 'restart') store.write(null);
      emit();
      return state;
    };
    return Object.freeze({
      get state() { return state; },
      step: () => STEPS[state.index],
      next: () => dispatch({ type: 'next' }),
      back: () => dispatch({ type: 'back' }),
      skip: () => dispatch({ type: 'skip' }),
      restart: () => dispatch({ type: 'restart' }),
      subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    });
  }

  return Object.freeze({ STORAGE_KEY, STEPS, initialState, reduce, counter, storage, createTour });
});
