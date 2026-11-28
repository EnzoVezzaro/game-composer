// Sandbox list model: rows built from the manifest, statuses only from real
// status results. DOM-free so it runs in Node tests and in the renderer.
(function defineSandboxModel(root, factory) {
  'use strict';
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else if (root) root.GCSandbox = api;
}(typeof window !== 'undefined' ? window : null, () => {
  'use strict';

  const STATUSES = Object.freeze(['unknown', 'starting', 'running', 'stopped', 'error']);
  const STATUS_LABELS = Object.freeze({
    unknown: 'Unknown', starting: 'Starting', running: 'Running', stopped: 'Stopped', error: 'Error',
  });
  const OPERATIONS = Object.freeze(['up', 'status', 'logs', 'stop', 'down']);
  const MAX_LOG_CHARS = 20_000;

  // Container states reported by `kiri container inspect` (Docker API vocabulary).
  const RUNTIME_STATES = Object.freeze({
    running: ['running', 'Running; URL reported by the runtime'],
    restarting: ['starting', 'Restarting'],
    created: ['stopped', 'Created, not started'],
    paused: ['stopped', 'Paused'],
    exited: ['stopped', 'Exited'],
    removing: ['stopped', 'Being removed'],
    absent: ['stopped', 'Not created yet'],
    dead: ['error', 'Container is dead; check logs'],
  });

  function mapRuntimeState(raw) {
    const key = String(raw || '').trim().toLowerCase();
    const known = RUNTIME_STATES[key];
    if (!known) return Object.freeze({ status: 'unknown', detail: key ? `Runtime reported "${key}"` : 'No state reported' });
    return Object.freeze({ status: known[0], detail: known[1] });
  }

  // "nes: running http://127.0.0.1:49153/" -> { nes: { state: 'running', url } }
  function parseStatusOutput(text) {
    const result = {};
    for (const line of String(text || '').split(/\r?\n/)) {
      const match = /^([A-Za-z0-9][A-Za-z0-9_.-]{0,62}):\s+(\S+)(?:\s+(\S+))?\s*$/.exec(line.trim());
      if (!match) continue;
      const url = match[3] && /^https?:\/\//.test(match[3]) ? match[3] : null;
      result[match[1]] = Object.freeze({ state: match[2], url });
    }
    return Object.freeze(result);
  }

  // "--- nes ---\n...\n--- snes ---\n..." -> { nes: '...', snes: '...' }
  function parseLogsOutput(text) {
    const result = {};
    let current = null;
    for (const line of String(text || '').split(/\r?\n/)) {
      const header = /^--- ([A-Za-z0-9][A-Za-z0-9_.-]{0,62}) ---$/.exec(line);
      if (header) { current = header[1]; result[current] = []; continue; }
      if (current) result[current].push(line);
    }
    return Object.freeze(Object.fromEntries(Object.entries(result).map(([name, lines]) => [name, lines.join('\n').trimEnd()])));
  }

  function sourceLabel(source) {
    if (!source || typeof source !== 'object') return '—';
    if (typeof source.path === 'string') return `local · ${source.path}`;
    if (typeof source.url === 'string') {
      const file = source.url.split('/').pop();
      try { return `${new URL(source.url).hostname} · ${file}`; } catch { return file || source.url; }
    }
    return '—';
  }

  function describeService(name, service) {
    const s = service && typeof service === 'object' ? service : {};
    const pick = (object, key) => (object && typeof object === 'object' ? object[key] : undefined);
    return Object.freeze({
      name,
      platform: String(pick(s.console, 'platform') || '—').toUpperCase(),
      model: pick(s.console, 'model') || null,
      game: pick(s.game, 'title') || '—',
      emulator: sourceLabel(pick(s.emulator, 'source')),
      cpus: pick(s.resources, 'cpus') ?? null,
      memory: pick(s.resources, 'memory') ?? null,
      port: pick(s.outputs, 'port') ?? null,
      video: pick(s.outputs, 'video') || '—',
      audio: pick(s.outputs, 'audio') || '—',
      network: pick(s.network, 'mode') || '—',
      gamepads: pick(s.controls, 'gamepads') ?? null,
      restart: pick(s.lifecycle, 'restart') || '—',
      dependsOn: Object.freeze(Array.isArray(s.depends_on) ? [...s.depends_on] : []),
      saves: pick(s.storage, 'saves') || '—',
    });
  }

  function emptyRow(spec) {
    return Object.freeze({
      spec,
      status: 'unknown',
      detail: 'No status checked yet',
      url: null,
      health: 'not checked',
      pending: null,
      lastAction: null,
      lastActionAt: null,
      logs: '',
      logsError: null,
      error: null,
    });
  }

  function createSandboxState(config) {
    const services = config && typeof config.services === 'object' && config.services ? config.services : {};
    const order = Object.keys(services);
    const rows = Object.fromEntries(order.map((name) => [name, emptyRow(describeService(name, services[name]))]));
    return Object.freeze({ order: Object.freeze(order), rows: Object.freeze(rows), checkedAt: null });
  }

  function patchRows(state, names, patch) {
    const rows = { ...state.rows };
    for (const name of names) {
      if (!rows[name]) continue;
      const current = rows[name];
      rows[name] = Object.freeze({ ...current, ...(typeof patch === 'function' ? patch(current, name) : patch) });
    }
    return Object.freeze({ ...state, rows: Object.freeze(rows) });
  }

  function targets(state, names) {
    return Array.isArray(names) && names.length ? names.filter((name) => state.rows[name]) : [...state.order];
  }

  function applyStatus(state, output, at) {
    const parsed = parseStatusOutput(output);
    const next = patchRows(state, Object.keys(parsed), (row, name) => {
      const mapped = mapRuntimeState(parsed[name].state);
      return {
        status: mapped.status,
        detail: mapped.detail,
        url: mapped.status === 'running' ? parsed[name].url : null,
        health: mapped.status === 'running' ? row.health : 'not checked',
        error: null,
      };
    });
    return Object.freeze({ ...next, checkedAt: at });
  }

  function reduceSuccess(state, event) {
    const names = targets(state, event.names);
    const done = { pending: null, lastAction: event.operation, lastActionAt: event.at };
    if (event.operation === 'status') return applyStatus(patchRows(state, names, { pending: null }), event.output, event.at);
    if (event.operation === 'logs') {
      const logs = parseLogsOutput(event.output);
      const unchanged = names.every((name) => (logs[name] ?? state.rows[name].logs) === state.rows[name].logs && !state.rows[name].logsError);
      if (event.quiet && unchanged) return state;
      return patchRows(state, names, (row, name) => ({
        ...(event.quiet ? {} : done), logs: (logs[name] ?? row.logs).slice(-MAX_LOG_CHARS), logsError: null,
      }));
    }
    if (event.operation === 'up') {
      // `up` returning is not proof of a running sandbox; a status check decides.
      return patchRows(state, names, { ...done, status: 'starting', detail: 'Up finished; waiting for a status check', error: null });
    }
    const removed = event.operation === 'down';
    return patchRows(state, names, {
      ...done,
      status: 'stopped',
      detail: removed ? 'Removed; saves and user data kept' : 'Stopped',
      url: null,
      health: 'not checked',
      error: null,
    });
  }

  function reduceFailure(state, event) {
    const names = targets(state, event.names);
    const base = { pending: null, lastAction: event.operation, lastActionAt: event.at };
    if (event.operation === 'logs') return patchRows(state, names, { ...(event.quiet ? {} : base), logsError: event.error });
    if (event.operation === 'status' || (event.error && event.error.cancelled)) {
      const detail = event.error && event.error.cancelled ? `${event.operation} cancelled; status not checked` : 'Status unavailable';
      return patchRows(state, names, { ...base, status: 'unknown', detail, url: null, error: event.error });
    }
    return patchRows(state, names, { ...base, status: 'error', detail: `${event.operation} failed`, url: null, error: event.error });
  }

  function reduceSandboxes(state, event) {
    switch (event.type) {
      case 'action-start': {
        if (!OPERATIONS.includes(event.operation)) return state;
        const names = targets(state, event.names);
        const patch = { pending: event.operation };
        if (event.operation === 'up') Object.assign(patch, { status: 'starting', detail: 'Up requested', error: null });
        return patchRows(state, names, patch);
      }
      case 'action-success':
        return reduceSuccess(state, event);
      case 'action-failure':
        return reduceFailure(state, event);
      case 'health':
        return patchRows(state, [event.name], (row) => (row.status === 'running' ? { health: event.health } : {}));
      default:
        return state;
    }
  }

  function summarize(state) {
    const counts = Object.fromEntries(STATUSES.map((status) => [status, 0]));
    for (const name of state.order) counts[state.rows[name].status] += 1;
    return Object.freeze({ total: state.order.length, ...counts });
  }

  function resourcesLabel(spec) {
    const cpu = spec.cpus === null ? '—' : `${spec.cpus} CPU`;
    return `${cpu} · ${spec.memory ?? '—'}`;
  }

  function isBusy(state) {
    return state.order.some((name) => state.rows[name].pending);
  }

  return Object.freeze({
    STATUSES, STATUS_LABELS, OPERATIONS, RUNTIME_STATES,
    mapRuntimeState, parseStatusOutput, parseLogsOutput, describeService,
    createSandboxState, reduceSandboxes, summarize, resourcesLabel, isBusy,
  });
}));
