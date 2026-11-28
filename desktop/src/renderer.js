// Game Composer desktop renderer.
// The lifecycle core below is pure (no DOM access) so it can be tested in Node;
// the DOM binding at the bottom only runs inside the Electron window.
(function initRenderer(root) {
  'use strict';

  const PHASES = Object.freeze(['parsing', 'up', 'status', 'logs', 'stop', 'down']);
  const PHASE_LABELS = Object.freeze({
    idle: 'Idle',
    parsing: 'Parse contract',
    up: 'Start services',
    status: 'Check status',
    logs: 'Collect logs',
    stop: 'Stop services',
    down: 'Tear down',
    error: 'Error',
  });
  const MAX_LOG_ENTRIES = 200;
  const MAX_DETAIL_CHARS = 600;

  const ERROR_TITLES = Object.freeze({
    PYTHON_API_SPAWN_FAILED: 'Python could not be started',
    PYTHON_API_ABORTED: 'The run was cancelled',
    PYTHON_API_TIMEOUT: 'The run timed out',
    PYTHON_API_OUTPUT_LIMIT: 'The run produced too much output',
    PYTHON_API_TERMINATED: 'The run was terminated',
    PYTHON_API_MODULE_UNAVAILABLE: 'The Game Composer Python package is not installed',
    PYTHON_API_CONFIG_NOT_FOUND: 'gamecomposer.yml was not found',
    PYTHON_API_PERMISSION_DENIED: 'Permission was denied',
    PYTHON_API_UNKNOWN_OPERATION: 'The lifecycle step is not supported',
    PYTHON_API_INVALID_REQUEST: 'The lifecycle request was invalid',
    PYTHON_API_OPERATION_FAILED: 'The lifecycle step failed',
    PYTHON_API_LIFECYCLE_FAILED: 'The lifecycle step failed',
  });

  function pad(value) {
    return String(value).padStart(2, '0');
  }

  function formatTime(date) {
    const value = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(value.getTime())) return '--:--:--';
    return `${pad(value.getHours())}:${pad(value.getMinutes())}:${pad(value.getSeconds())}`;
  }

  // Removes markdown markup so errors read as plain sentences.
  function cleanMessage(text) {
    if (text === undefined || text === null) return '';
    const cleaned = String(text)
      .replace(/```[a-z]*\n?/gi, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/^\s{0,3}#{1,6}\s+/gm, '')
      .replace(/^\s{0,3}>\s?/gm, '')
      .replace(/^\s*[-*+]\s+/gm, '')
      .replace(/(\*\*|__)(.+?)\1/g, '$2')
      .replace(/(^|[\s(])[*_]([^*_\s][^*_]*?)[*_](?=[\s).,:;!?]|$)/g, '$1$2')
      .replace(/`([^`]*)`/g, '$1')
      .replace(/[ \t]+/g, ' ')
      .replace(/\s*\n\s*/g, ' ')
      .trim();
    return cleaned.length > MAX_DETAIL_CHARS ? `${cleaned.slice(0, MAX_DETAIL_CHARS - 1)}…` : cleaned;
  }

  function describeError(error) {
    const code = error && typeof error.code === 'string' ? error.code : null;
    const rawMessage = error instanceof Error || (error && typeof error.message === 'string')
      ? error.message
      : typeof error === 'string' ? error : '';
    const message = cleanMessage(rawMessage) || 'No error detail was reported.';
    const title = (code && ERROR_TITLES[code]) || 'Lifecycle could not run';
    return Object.freeze({ title, message, code });
  }

  function createSteps() {
    return Object.freeze(Object.fromEntries(
      PHASES.map((phase) => [phase, Object.freeze({ state: 'pending', at: null })]),
    ));
  }

  function createInitialState() {
    return Object.freeze({
      status: 'idle',
      phase: 'idle',
      startedAt: null,
      updatedAt: null,
      phasesReported: false,
      steps: createSteps(),
      log: Object.freeze([]),
      error: null,
    });
  }

  function appendLog(log, entry) {
    const next = [...log, Object.freeze(entry)];
    return Object.freeze(next.length > MAX_LOG_ENTRIES ? next.slice(next.length - MAX_LOG_ENTRIES) : next);
  }

  function withStep(steps, phase, step) {
    return Object.freeze({ ...steps, [phase]: Object.freeze(step) });
  }

  function completeActive(steps, at) {
    return Object.freeze(Object.fromEntries(Object.entries(steps).map(([phase, step]) => [
      phase,
      step.state === 'active' ? Object.freeze({ state: 'done', at }) : step,
    ])));
  }

  function reducePhase(state, event) {
    if (state.status !== 'running') return state;
    if (!PHASES.includes(event.phase)) {
      return Object.freeze({
        ...state,
        updatedAt: event.at,
        log: appendLog(state.log, { at: event.at, level: 'warn', text: `Runner reported an unrecognized phase: ${cleanMessage(event.phase)}` }),
      });
    }
    const steps = withStep(completeActive(state.steps, event.at), event.phase, { state: 'active', at: event.at });
    const detail = cleanMessage(event.detail);
    return Object.freeze({
      ...state,
      phase: event.phase,
      updatedAt: event.at,
      phasesReported: true,
      steps,
      log: appendLog(state.log, { at: event.at, level: 'info', text: `${PHASE_LABELS[event.phase]}${detail ? `: ${detail}` : ''}` }),
    });
  }

  function reduceFailure(state, event) {
    const error = describeError(event.error);
    const failedPhase = PHASES.find((phase) => state.steps[phase].state === 'active');
    const steps = failedPhase ? withStep(state.steps, failedPhase, { state: 'failed', at: event.at }) : state.steps;
    return Object.freeze({
      ...state,
      status: 'error',
      phase: 'error',
      updatedAt: event.at,
      steps,
      error,
      log: appendLog(state.log, { at: event.at, level: 'error', text: `${error.title}. ${error.message}` }),
    });
  }

  function reduceSuccess(state, event) {
    const detail = typeof event.result === 'string' ? cleanMessage(event.result) : '';
    const text = state.phasesReported
      ? 'Lifecycle finished.'
      : 'Lifecycle finished. The runner did not report individual phases.';
    return Object.freeze({
      ...state,
      status: 'succeeded',
      phase: 'idle',
      updatedAt: event.at,
      steps: completeActive(state.steps, event.at),
      log: appendLog(state.log, { at: event.at, level: 'info', text: detail ? `${text} Output: ${detail}` : text }),
    });
  }

  function reduce(state, event) {
    switch (event.type) {
      case 'start':
        if (state.status === 'running') return state;
        return Object.freeze({
          ...createInitialState(),
          status: 'running',
          startedAt: event.at,
          updatedAt: event.at,
          log: appendLog(state.log, { at: event.at, level: 'info', text: 'Lifecycle run requested.' }),
        });
      case 'phase':
        return reducePhase(state, event);
      case 'success':
        return state.status === 'running' ? reduceSuccess(state, event) : state;
      case 'failure':
        return state.status === 'running' ? reduceFailure(state, event) : state;
      case 'clear-log':
        return Object.freeze({ ...state, log: Object.freeze([]) });
      default:
        return state;
    }
  }

  function statusText(state) {
    const at = state.updatedAt ? ` · ${formatTime(state.updatedAt)}` : '';
    if (state.status === 'running') {
      const current = state.phasesReported ? PHASE_LABELS[state.phase] : 'Waiting for runner';
      return `Running: ${current}${at}`;
    }
    if (state.status === 'error') return `Error: ${state.error ? state.error.title : 'Lifecycle could not run'}${at}`;
    if (state.status === 'succeeded') return `Finished${at}`;
    return 'Idle: no lifecycle run yet';
  }

  function stepText(phase, step) {
    const label = PHASE_LABELS[phase];
    const states = { pending: 'not started', active: 'in progress', done: 'done', failed: 'failed' };
    const at = step.at ? ` at ${formatTime(step.at)}` : '';
    return `${label}: ${states[step.state] || step.state}${at}`;
  }

  const core = Object.freeze({
    PHASES,
    PHASE_LABELS,
    ERROR_TITLES,
    MAX_LOG_ENTRIES,
    formatTime,
    cleanMessage,
    describeError,
    createInitialState,
    reduce,
    statusText,
    stepText,
  });

  if (typeof module !== 'undefined' && module.exports) module.exports = core;
  if (!root || !root.document) return;

  // ---------- DOM binding ----------
  const doc = root.document;
  const desktop = root.gameComposerDesktop;
  const el = (id) => doc.getElementById(id);
  const ui = {
    adapterMessage: el('adapter-message'),
    runButton: el('run-button'),
    runHint: el('run-hint'),
    lifecycle: el('lifecycle'),
    lifecycleState: el('lifecycle-state'),
    lifecycleStatus: el('lifecycle-status'),
    steps: el('lifecycle-steps'),
    errorPanel: el('lifecycle-error'),
    errorTitle: el('lifecycle-error-title'),
    errorMessage: el('lifecycle-error-message'),
    errorCode: el('lifecycle-error-code'),
    log: el('lifecycle-log'),
    logEmpty: el('lifecycle-log-empty'),
    clearLog: el('clear-log'),
    rail: el('rail-nav'),
  };

  let state = createInitialState();

  function renderSteps() {
    const items = PHASES.map((phase) => {
      const step = state.steps[phase];
      const item = doc.createElement('li');
      item.className = `step step-${step.state}`;
      item.dataset.phase = phase;
      if (step.state === 'active') item.setAttribute('aria-current', 'step');
      const marker = doc.createElement('span');
      marker.className = 'step-marker';
      marker.setAttribute('aria-hidden', 'true');
      const label = doc.createElement('span');
      label.className = 'step-label';
      label.textContent = PHASE_LABELS[phase];
      const time = doc.createElement('time');
      time.className = 'step-time';
      if (step.at) time.dateTime = new Date(step.at).toISOString();
      time.textContent = step.at ? formatTime(step.at) : '--:--:--';
      const sr = doc.createElement('span');
      sr.className = 'visually-hidden';
      sr.textContent = stepText(phase, step);
      item.append(marker, label, time, sr);
      label.setAttribute('aria-hidden', 'true');
      time.setAttribute('aria-hidden', 'true');
      return item;
    });
    ui.steps.replaceChildren(...items);
  }

  function renderLog() {
    const entries = state.log.map((entry) => {
      const item = doc.createElement('li');
      item.className = `log-entry log-${entry.level}`;
      const time = doc.createElement('time');
      time.dateTime = new Date(entry.at).toISOString();
      time.textContent = formatTime(entry.at);
      const text = doc.createElement('span');
      text.textContent = entry.text;
      item.append(time, text);
      return item;
    });
    ui.log.replaceChildren(...entries);
    ui.logEmpty.hidden = entries.length > 0;
    ui.clearLog.disabled = entries.length === 0;
    ui.log.scrollTop = ui.log.scrollHeight;
  }

  function render() {
    const running = state.status === 'running';
    ui.lifecycle.dataset.status = state.status;
    ui.lifecycle.setAttribute('aria-busy', String(running));
    ui.lifecycleState.textContent = state.status === 'error' ? 'ERROR' : state.status.toUpperCase();
    ui.lifecycleStatus.textContent = statusText(state);
    ui.runButton.disabled = running || !canRun();
    ui.runButton.setAttribute('aria-describedby', 'run-hint lifecycle-status');
    ui.errorPanel.hidden = state.status !== 'error';
    if (state.error) {
      ui.errorTitle.textContent = state.error.title;
      ui.errorMessage.textContent = state.error.message;
      ui.errorCode.hidden = !state.error.code;
      ui.errorCode.textContent = state.error.code ? `Code ${state.error.code}` : '';
    }
    renderSteps();
    renderLog();
  }

  function dispatch(event) {
    state = reduce(state, { at: Date.now(), ...event });
    render();
  }

  function canRun() {
    return Boolean(desktop && typeof desktop.runLifecycle === 'function');
  }

  async function runLifecycle() {
    if (state.status === 'running' || !canRun()) return;
    dispatch({ type: 'start' });
    try {
      // Runners that support progress call onPhase(phase, detail); others are reported as such.
      const result = await desktop.runLifecycle({
        onPhase: (phase, detail) => dispatch({ type: 'phase', phase, detail }),
      });
      dispatch({ type: 'success', result });
    } catch (error) {
      dispatch({ type: 'failure', error });
    }
    ui.runButton.focus();
  }

  function initAdapterMessage() {
    if (!desktop) {
      ui.adapterMessage.textContent = 'Desktop bridge unavailable in this window';
      ui.runHint.textContent = 'The desktop bridge did not load, so lifecycle actions are unavailable.';
    } else if (desktop.contractStatus !== 'UNVERIFIED') {
      ui.adapterMessage.textContent = 'Adapter status is not recognized';
    }
  }

  // Roving focus for the navigation rail: arrow keys move between enabled buttons.
  function initRailKeyboard() {
    ui.rail.addEventListener('keydown', (event) => {
      const keys = ['ArrowDown', 'ArrowUp', 'Home', 'End'];
      if (!keys.includes(event.key)) return;
      const buttons = [...ui.rail.querySelectorAll('button:not([disabled])')];
      const index = buttons.indexOf(doc.activeElement);
      if (index === -1 || buttons.length === 0) return;
      event.preventDefault();
      const last = buttons.length - 1;
      const next = { ArrowDown: Math.min(index + 1, last), ArrowUp: Math.max(index - 1, 0), Home: 0, End: last }[event.key];
      buttons[next].focus();
    });
  }

  initAdapterMessage();
  initRailKeyboard();
  ui.runButton.addEventListener('click', runLifecycle);
  ui.clearLog.addEventListener('click', () => dispatch({ type: 'clear-log' }));
  render();
}(typeof window !== 'undefined' ? window : null));
