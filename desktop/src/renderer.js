// Game Composer desktop renderer.
// The lifecycle core below is pure (no DOM access) so it can be tested in Node;
// the DOM binding at the bottom only runs inside the Electron window.
(function initRenderer(root) {
  'use strict';

  const PHASES = Object.freeze(['parsing', 'up', 'status', 'logs', 'stop', 'down']);
  const OPERATIONS = Object.freeze(['up', 'status', 'logs', 'stop', 'down']);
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
  // What a finished operation says about the services. Status and logs only read.
  const OPERATION_EFFECTS = Object.freeze({ up: 'up', stop: 'stopped', down: 'down' });
  const SERVICE_STATE_LABELS = Object.freeze({
    none: 'Not started',
    up: 'Up requested',
    stopped: 'Stopped',
    down: 'Torn down',
  });
  const RUNNING_LABELS = Object.freeze({
    up: 'Starting…',
    status: 'Checking…',
    logs: 'Reading logs…',
    stop: 'Stopping…',
    down: 'Tearing down…',
  });
  const MAX_LOG_ENTRIES = 200;
  const MAX_OUTPUT_LINES = 40;
  const MAX_DETAIL_CHARS = 600;
  const MAX_FIELD_CHARS = 80;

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

  function describeError(error, fallbackTitle = 'Lifecycle could not run') {
    const code = error && typeof error.code === 'string' ? error.code : null;
    const rawMessage = error instanceof Error || (error && typeof error.message === 'string')
      ? error.message
      : typeof error === 'string' ? error : '';
    const message = cleanMessage(rawMessage) || 'No error detail was reported.';
    const title = (code && ERROR_TITLES[code]) || fallbackTitle;
    return Object.freeze({ title, message, code });
  }

  // ---------- Project summary (pure) ----------

  function field(value) {
    if (value === undefined || value === null || value === '') return null;
    const text = cleanMessage(value);
    return text.length > MAX_FIELD_CHARS ? `${text.slice(0, MAX_FIELD_CHARS - 1)}…` : text;
  }

  function basename(filePath) {
    return String(filePath || '').split(/[\\/]/).filter(Boolean).pop() || '';
  }

  // Converts a Kubernetes-style memory string ("256MiB", "1Gi", "512M") to MiB.
  function parseMemory(value) {
    const match = /^\s*(\d+(?:\.\d+)?)\s*(Ki|Mi|Gi|Ti|K|M|G|T)?(?:i?B)?\s*$/i.exec(String(value ?? ''));
    if (!match) return null;
    const amount = Number(match[1]);
    const unit = (match[2] || 'Mi').toLowerCase();
    const factors = { ki: 1 / 1024, k: 1 / 1024, mi: 1, m: 1, gi: 1024, g: 1024, ti: 1024 * 1024, t: 1024 * 1024 };
    return amount * factors[unit];
  }

  function formatMemory(mib) {
    if (mib === null || mib === undefined || !Number.isFinite(mib)) return '—';
    if (mib >= 1024) return `${Number((mib / 1024).toFixed(1))} GiB`;
    return `${Number(mib.toFixed(1))} MiB`;
  }

  function summarizeService(id, service) {
    const spec = service && typeof service === 'object' ? service : {};
    const consoleSpec = spec.console || {};
    const resources = spec.resources || {};
    const outputs = spec.outputs || {};
    const cpus = Number(resources.cpus);
    const port = Number(outputs.port);
    const platform = field(consoleSpec.platform);
    return Object.freeze({
      id: field(id) || 'service',
      game: field(spec.game && spec.game.title) || '—',
      console: platform ? platform.toUpperCase() : '—',
      cpus: Number.isFinite(cpus) && cpus > 0 ? cpus : null,
      memoryMiB: parseMemory(resources.memory),
      network: field(spec.network && spec.network.mode) || '—',
      port: Number.isInteger(port) && port > 0 ? port : null,
    });
  }

  function summarizeProject(result) {
    const source = result && typeof result === 'object' ? result : {};
    const config = source.config && typeof source.config === 'object' ? source.config : {};
    const servicesSpec = config.services && typeof config.services === 'object' ? config.services : {};
    const services = Object.freeze(Object.entries(servicesSpec).map(([id, spec]) => summarizeService(id, spec)));
    const sum = (key) => services.reduce((total, service) => (service[key] === null ? total : total + service[key]), 0);
    return Object.freeze({
      name: field(config.name) || field(basename(source.configPath)) || 'Untitled project',
      configPath: field(source.configPath) ? cleanMessage(source.configPath) : null,
      services,
      totals: Object.freeze({ services: services.length, cpus: sum('cpus'), memoryMiB: sum('memoryMiB') }),
    });
  }

  function summaryText(project) {
    if (!project) return 'No services';
    const { services, cpus, memoryMiB } = project.totals;
    if (services === 0) return 'No services declared';
    const noun = services === 1 ? 'service' : 'services';
    return `${services} ${noun} · ${Number(cpus.toFixed(2))} CPU · ${formatMemory(memoryMiB)} requested`;
  }

  // ---------- Lifecycle state (pure) ----------

  function createSteps() {
    return Object.freeze(Object.fromEntries(
      PHASES.map((phase) => [phase, Object.freeze({ state: 'pending', at: null })]),
    ));
  }

  function createInitialState() {
    return Object.freeze({
      status: 'idle',
      phase: 'idle',
      operation: null,
      startedAt: null,
      updatedAt: null,
      phasesReported: false,
      steps: createSteps(),
      log: Object.freeze([]),
      error: null,
      project: null,
      projectStatus: 'none',
      projectError: null,
      serviceState: 'none',
    });
  }

  function appendLog(log, ...entries) {
    const next = [...log, ...entries.map((entry) => Object.freeze(entry))];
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

  // Bridge results look like { operation, ok, output, lines }; older runners return a string.
  function outputLines(result) {
    if (!result || typeof result !== 'object') return [];
    const lines = Array.isArray(result.lines) ? result.lines : String(result.output ?? '').split(/\r?\n/);
    return lines.map((line) => String(line ?? '').replace(/\s+$/, '')).filter((line) => line.trim() !== '');
  }

  function reduceSuccess(state, event) {
    const detail = typeof event.result === 'string' ? cleanMessage(event.result) : '';
    const name = state.operation ? `${PHASE_LABELS[state.operation]} finished.` : 'Lifecycle finished.';
    const text = state.phasesReported ? name : `${name} The runner did not report individual phases.`;
    const lines = outputLines(event.result);
    const shown = lines.slice(0, MAX_OUTPUT_LINES).map((line) => ({ at: event.at, level: 'output', text: cleanMessage(line) }));
    const extra = lines.length > MAX_OUTPUT_LINES
      ? [{ at: event.at, level: 'output', text: `… ${lines.length - MAX_OUTPUT_LINES} more lines not shown.` }]
      : [];
    const empty = event.result && typeof event.result === 'object' && lines.length === 0
      ? [{ at: event.at, level: 'output', text: 'No output.' }]
      : [];
    return Object.freeze({
      ...state,
      status: 'succeeded',
      phase: 'idle',
      updatedAt: event.at,
      steps: completeActive(state.steps, event.at),
      serviceState: OPERATION_EFFECTS[state.operation] || state.serviceState,
      log: appendLog(state.log, { at: event.at, level: 'info', text: detail ? `${text} Output: ${detail}` : text }, ...shown, ...extra, ...empty),
    });
  }

  function reduceStart(state, event) {
    if (state.status === 'running' || state.projectStatus === 'opening') return state;
    const operation = OPERATIONS.includes(event.operation) ? event.operation : null;
    const label = operation ? `${PHASE_LABELS[operation]} requested.` : 'Lifecycle run requested.';
    return Object.freeze({
      ...state,
      status: 'running',
      phase: 'idle',
      operation,
      startedAt: event.at,
      updatedAt: event.at,
      phasesReported: false,
      error: null,
      log: appendLog(state.log, { at: event.at, level: 'info', text: label }),
    });
  }

  function reduceProject(state, event) {
    if (state.status === 'running') return state;
    if (event.type === 'project-opening') {
      return state.projectStatus === 'opening' ? state : Object.freeze({ ...state, projectStatus: 'opening', projectError: null });
    }
    if (state.projectStatus !== 'opening') return state;
    if (event.type === 'project-cancelled') {
      return Object.freeze({ ...state, projectStatus: state.project ? 'open' : 'none' });
    }
    if (event.type === 'project-failed') {
      const error = describeError(event.error, 'Project could not be opened');
      return Object.freeze({
        ...state,
        projectStatus: state.project ? 'open' : 'error',
        projectError: error,
        log: appendLog(state.log, { at: event.at, level: 'error', text: `${error.title}. ${error.message}` }),
      });
    }
    const project = summarizeProject(event.result);
    return Object.freeze({
      ...createInitialState(),
      log: appendLog(state.log, { at: event.at, level: 'info', text: `Opened ${project.name}: ${summaryText(project)}.` }),
      steps: withStep(createSteps(), 'parsing', { state: 'done', at: event.at }),
      updatedAt: event.at,
      project,
      projectStatus: 'open',
    });
  }

  function reduce(state, event) {
    switch (event.type) {
      case 'start':
        return reduceStart(state, event);
      case 'phase':
        return reducePhase(state, event);
      case 'success':
        return state.status === 'running' ? reduceSuccess(state, event) : state;
      case 'failure':
        return state.status === 'running' ? reduceFailure(state, event) : state;
      case 'project-opening':
      case 'project-opened':
      case 'project-failed':
      case 'project-cancelled':
        return reduceProject(state, event);
      case 'clear-log':
        return Object.freeze({ ...state, log: Object.freeze([]) });
      default:
        return state;
    }
  }

  function statusText(state) {
    const at = state.updatedAt ? ` · ${formatTime(state.updatedAt)}` : '';
    if (state.status === 'running') {
      let current = 'Waiting for runner';
      if (state.phasesReported) current = PHASE_LABELS[state.phase];
      else if (state.operation) current = `${PHASE_LABELS[state.operation]} (waiting for runner)`;
      return `Running: ${current}${at}`;
    }
    if (state.status === 'error') return `Error: ${state.error ? state.error.title : 'Lifecycle could not run'}${at}`;
    if (state.status === 'succeeded') return `Finished${state.operation ? `: ${PHASE_LABELS[state.operation]}` : ''}${at}`;
    if (state.projectStatus === 'open') return `Ready: contract parsed${at}`;
    return 'Idle: no lifecycle run yet';
  }

  function stepText(phase, step) {
    const label = PHASE_LABELS[phase];
    const states = { pending: 'not started', active: 'in progress', done: 'done', failed: 'failed' };
    const at = step.at ? ` at ${formatTime(step.at)}` : '';
    return `${label}: ${states[step.state] || step.state}${at}`;
  }

  // The state column is derived from the last finished action, never from a live probe.
  function serviceStateView(state) {
    if (state.status === 'running' && state.operation) {
      return Object.freeze({ key: 'busy', label: RUNNING_LABELS[state.operation] });
    }
    const key = SERVICE_STATE_LABELS[state.serviceState] ? state.serviceState : 'none';
    return Object.freeze({ key, label: SERVICE_STATE_LABELS[key] });
  }

  function actionHint(state, env) {
    if (!env.bridge) return 'The desktop bridge did not load, so lifecycle actions are unavailable.';
    if (state.projectStatus === 'opening') return 'Opening project. Choose a gamecomposer.yml file in the dialog.';
    if (state.status === 'running') return `${PHASE_LABELS[state.operation] || 'Lifecycle'} is running. Actions unlock when it finishes.`;
    if (env.canOpen && !state.project) return 'Open a project to enable lifecycle actions.';
    if (state.project && state.project.totals.services === 0) return 'This project declares no services. Lifecycle actions will report that.';
    if (state.serviceState === 'up') return 'Services were started. Use Status or Logs to check them, Stop or Down to end the run.';
    return 'The contract is unverified. Up starts the services and reports why it cannot if the runtime is missing.';
  }

  function playerView(state) {
    const port = state.project && (state.project.services.find((service) => service.port) || {}).port;
    if (state.serviceState === 'up' && port) {
      return Object.freeze({
        key: 'expected',
        caption: `Up was requested. The player is expected on local port ${port} but stays unverified until launch.`,
        label: `Player surface. Unverified until launch: expected on local port ${port}.`,
      });
    }
    return Object.freeze({
      key: 'empty',
      caption: 'No game session. The player appears here after a verified launch.',
      label: 'Player surface placeholder. Unverified until launch: no game session is running.',
    });
  }

  const core = Object.freeze({
    PHASES,
    OPERATIONS,
    PHASE_LABELS,
    ERROR_TITLES,
    MAX_LOG_ENTRIES,
    MAX_OUTPUT_LINES,
    formatTime,
    cleanMessage,
    describeError,
    parseMemory,
    formatMemory,
    summarizeProject,
    summaryText,
    createInitialState,
    reduce,
    statusText,
    stepText,
    serviceStateView,
    actionHint,
    playerView,
  });

  if (typeof module !== 'undefined' && module.exports) module.exports = core;
  if (!root || !root.document) return;

  // ---------- DOM binding ----------
  const doc = root.document;
  const desktop = root.gameComposerDesktop;
  const el = (id) => doc.getElementById(id);
  const ui = {
    adapterMessage: el('adapter-message'),
    openProject: el('open-project'),
    runButton: el('run-button'),
    actionStatus: el('action-status'),
    actionLogs: el('action-logs'),
    actionStop: el('action-stop'),
    actionDown: el('action-down'),
    runHint: el('run-hint'),
    pageTitle: el('page-title'),
    projectPath: el('project-path'),
    projectCrumb: el('project-crumb'),
    connection: el('connection'),
    connectionLabel: el('connection-label'),
    servicesPanel: el('services-panel'),
    servicesSummary: el('services-summary'),
    servicesEmpty: el('services-empty'),
    servicesEmptyTitle: el('services-empty-title'),
    servicesEmptyText: el('services-empty-text'),
    servicesTableWrap: el('services-table-wrap'),
    servicesBody: el('services-body'),
    projectError: el('project-error'),
    projectErrorTitle: el('project-error-title'),
    projectErrorMessage: el('project-error-message'),
    lifecycle: el('lifecycle'),
    lifecycleState: el('lifecycle-state'),
    lifecycleStatus: el('lifecycle-status'),
    progress: el('lifecycle-progress'),
    steps: el('lifecycle-steps'),
    errorPanel: el('lifecycle-error'),
    errorTitle: el('lifecycle-error-title'),
    errorMessage: el('lifecycle-error-message'),
    errorCode: el('lifecycle-error-code'),
    log: el('lifecycle-log'),
    logEmpty: el('lifecycle-log-empty'),
    clearLog: el('clear-log'),
    playerSurface: el('player-surface'),
    playerCaption: el('player-caption'),
    rail: el('rail-nav'),
  };
  const actionButtons = [
    ['up', ui.runButton],
    ['status', ui.actionStatus],
    ['logs', ui.actionLogs],
    ['stop', ui.actionStop],
    ['down', ui.actionDown],
  ];

  let state = createInitialState();

  const canRun = () => Boolean(desktop && typeof desktop.runLifecycle === 'function');
  const canOpen = () => Boolean(desktop && typeof desktop.openProject === 'function');
  // A host without openProject supplies its own project, so actions stay available there.
  const actionsReady = () => canRun() && (!canOpen() || Boolean(state.project));

  function make(tag, className, text) {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function renderSteps() {
    const items = PHASES.map((phase) => {
      const step = state.steps[phase];
      const item = make('li', `step step-${step.state}`);
      item.dataset.phase = phase;
      if (step.state === 'active') item.setAttribute('aria-current', 'step');
      const marker = make('span', 'step-marker');
      marker.setAttribute('aria-hidden', 'true');
      const label = make('span', 'step-label', PHASE_LABELS[phase]);
      const time = make('time', 'step-time', step.at ? formatTime(step.at) : '--:--:--');
      if (step.at) time.dateTime = new Date(step.at).toISOString();
      const sr = make('span', 'visually-hidden', stepText(phase, step));
      label.setAttribute('aria-hidden', 'true');
      time.setAttribute('aria-hidden', 'true');
      item.append(marker, label, time, sr);
      return item;
    });
    ui.steps.replaceChildren(...items);
  }

  function renderLog() {
    const entries = state.log.map((entry) => {
      const item = make('li', `log-entry log-${entry.level}`);
      const time = make('time', '', formatTime(entry.at));
      time.dateTime = new Date(entry.at).toISOString();
      item.append(time, make('span', '', entry.text));
      return item;
    });
    ui.log.replaceChildren(...entries);
    ui.logEmpty.hidden = entries.length > 0;
    ui.clearLog.disabled = entries.length === 0;
    ui.log.scrollTop = ui.log.scrollHeight;
  }

  function cell(label, text, className) {
    const td = make('td', className, text);
    td.dataset.label = label;
    return td;
  }

  function renderServices() {
    const { project, projectStatus } = state;
    const hasRows = Boolean(project && project.services.length);
    ui.servicesPanel.dataset.project = projectStatus;
    ui.servicesPanel.setAttribute('aria-busy', String(projectStatus === 'opening'));
    ui.servicesSummary.textContent = projectStatus === 'opening' ? 'Opening…' : summaryText(project);
    ui.servicesTableWrap.hidden = !hasRows;
    ui.servicesEmpty.hidden = hasRows;
    if (!hasRows) {
      const [title, text] = projectStatus === 'opening'
        ? ['Opening project…', 'Parsing gamecomposer.yml with the SDK.']
        : project
          ? ['No services declared', 'Add a service under services: in gamecomposer.yml, then open the project again.']
          : ['No project open', 'Services, their declared CPU and memory, and their lifecycle state appear here after you open a gamecomposer.yml file.'];
      ui.servicesEmptyTitle.textContent = title;
      ui.servicesEmptyText.textContent = text;
    }
    const view = serviceStateView(state);
    const rows = hasRows ? project.services.map((service) => {
      const row = make('tr');
      const name = make('th', 'service-id', service.id);
      name.setAttribute('scope', 'row');
      const badge = make('span', `svc-state svc-${view.key}`, view.label);
      const stateCell = cell('State', undefined);
      stateCell.append(badge);
      row.append(
        name,
        cell('Game', service.game),
        cell('Console', service.console),
        cell('CPU', service.cpus === null ? '—' : String(service.cpus), 'num'),
        cell('Memory', formatMemory(service.memoryMiB), 'num'),
        cell('Network', service.network),
        cell('Port', service.port === null ? '—' : String(service.port), 'num'),
        stateCell,
      );
      return row;
    }) : [];
    ui.servicesBody.replaceChildren(...rows);
    ui.projectError.hidden = !state.projectError;
    if (state.projectError) {
      ui.projectErrorTitle.textContent = state.projectError.title;
      ui.projectErrorMessage.textContent = state.projectError.message;
    }
  }

  function renderHeader() {
    const { project } = state;
    ui.pageTitle.textContent = project ? project.name : 'No project open';
    ui.projectCrumb.textContent = project ? project.name : 'No project';
    ui.projectPath.textContent = project
      ? (project.configPath || 'gamecomposer.yml')
      : 'Open a gamecomposer.yml file to list its services.';
    ui.connection.dataset.state = canRun() ? 'ready' : 'offline';
    ui.connectionLabel.textContent = canRun() ? 'BRIDGE READY' : 'BRIDGE UNAVAILABLE';
  }

  function renderActions() {
    const running = state.status === 'running';
    const opening = state.projectStatus === 'opening';
    const ready = actionsReady() && !running && !opening;
    for (const [operation, button] of actionButtons) {
      button.disabled = !ready;
      button.setAttribute('aria-describedby', 'run-hint lifecycle-status');
      if (running && state.operation === operation) button.setAttribute('aria-busy', 'true');
      else button.setAttribute('aria-busy', 'false');
    }
    // Exactly one primary action: Open until a project is loaded, then Up.
    const openIsPrimary = canOpen() && !state.project;
    ui.openProject.className = openIsPrimary ? 'btn btn-primary' : 'btn';
    ui.runButton.className = openIsPrimary ? 'btn' : 'btn btn-primary';
    ui.openProject.disabled = !canOpen() || running || opening;
    ui.openProject.hidden = !canOpen() && Boolean(desktop);
    ui.runHint.textContent = actionHint(state, { bridge: Boolean(desktop), canOpen: canOpen() });
  }

  function renderPlayer() {
    const view = playerView(state);
    ui.playerSurface.dataset.state = view.key;
    ui.playerSurface.setAttribute('aria-label', view.label);
    ui.playerCaption.textContent = view.caption;
  }

  function render() {
    const running = state.status === 'running';
    ui.lifecycle.dataset.status = state.status;
    ui.lifecycle.setAttribute('aria-busy', String(running));
    ui.lifecycleState.textContent = state.status === 'error' ? 'ERROR' : state.status.toUpperCase();
    ui.lifecycleStatus.textContent = statusText(state);
    ui.progress.hidden = !running;
    ui.progress.setAttribute('aria-valuetext', running ? statusText(state) : 'Not running');
    ui.errorPanel.hidden = state.status !== 'error';
    if (state.error) {
      ui.errorTitle.textContent = state.error.title;
      ui.errorMessage.textContent = state.error.message;
      ui.errorCode.hidden = !state.error.code;
      ui.errorCode.textContent = state.error.code ? `Code ${state.error.code}` : '';
    }
    renderHeader();
    renderActions();
    renderServices();
    renderPlayer();
    renderSteps();
    renderLog();
  }

  function dispatch(event) {
    state = reduce(state, { at: Date.now(), ...event });
    render();
  }

  async function runOperation(operation, button) {
    if (state.status === 'running' || !actionsReady()) return;
    dispatch({ type: 'start', operation });
    try {
      // Runners that support progress call onPhase(phase, detail); others are reported as such.
      const result = await desktop.runLifecycle({
        operation,
        onPhase: (phase, detail) => dispatch({ type: 'phase', phase, detail }),
      });
      dispatch({ type: 'success', result });
    } catch (error) {
      dispatch({ type: 'failure', error });
    }
    button.focus();
  }

  async function openProject() {
    if (!canOpen() || state.status === 'running' || state.projectStatus === 'opening') return;
    dispatch({ type: 'project-opening' });
    try {
      const result = await desktop.openProject();
      dispatch(result ? { type: 'project-opened', result } : { type: 'project-cancelled' });
    } catch (error) {
      dispatch({ type: 'project-failed', error });
    }
    (state.project ? ui.runButton : ui.openProject).focus();
  }

  function initAdapterMessage() {
    if (!desktop) {
      ui.adapterMessage.textContent = 'Desktop bridge unavailable in this window';
    } else if (desktop.contractStatus !== 'UNVERIFIED') {
      ui.adapterMessage.textContent = 'Adapter status is not recognized';
    } else {
      ui.adapterMessage.textContent = 'Contract unverified: waiting for a project';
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
  for (const [operation, button] of actionButtons) {
    button.addEventListener('click', () => runOperation(operation, button));
  }
  ui.openProject.addEventListener('click', openProject);
  ui.clearLog.addEventListener('click', () => dispatch({ type: 'clear-log' }));
  render();
}(typeof window !== 'undefined' ? window : null));
