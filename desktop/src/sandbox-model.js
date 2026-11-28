// Sandbox list model. Rows come from the open manifests plus the instance list
// read from Kiri (`gamecompose ls`), so what the app shows survives restarts.
// A row is one service of one instance of one project, keyed
// "<configPath>#<instance>#<service>". DOM-free: runs in Node tests and the renderer.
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
  const DEFAULT_INSTANCE = '1';
  const INSTANCE_ID = /^[a-z0-9]{1,16}$/;

  // Container states reported by Kiri (Docker API vocabulary).
  const RUNTIME_STATES = Object.freeze({
    running: ['running', 'Running'],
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

  function rowKey(configPath, instance, service) {
    return `${configPath}#${instance}#${service}`;
  }

  function groupKey(configPath, instance) {
    return `${configPath}#${instance}`;
  }

  function instanceRank(id) {
    return /^\d+$/.test(id) ? [0, Number(id), id] : [1, 0, id];
  }

  function compareInstances(a, b) {
    const [x, y] = [instanceRank(a), instanceRank(b)];
    return x[0] - y[0] || x[1] - y[1] || (x[2] < y[2] ? -1 : x[2] > y[2] ? 1 : 0);
  }

  function emptyRow(key, project, instance, spec) {
    return {
      key,
      configPath: project.configPath,
      instance,
      service: spec.name,
      spec,
      container: null,
      status: 'stopped',
      detail: 'Not created yet',
      url: null,
      health: 'not checked',
      pending: null,
      lastAction: null,
      lastActionAt: null,
      logs: '',
      logsError: null,
      error: null,
    };
  }

  const EMPTY = Object.freeze({
    projects: Object.freeze([]), groups: Object.freeze([]), order: Object.freeze([]),
    rows: Object.freeze({}), others: Object.freeze([]), checkedAt: null,
  });

  function createSandboxState() {
    return EMPTY;
  }

  // Keeps what only the app knows (pending action, logs, last action, health)
  // and takes container state from the Kiri listing.
  function carry(previous, fresh) {
    if (!previous) return fresh;
    const kept = {
      pending: previous.pending,
      lastAction: previous.lastAction,
      lastActionAt: previous.lastActionAt,
      logs: previous.logs,
      logsError: previous.logsError,
      error: fresh.status === 'running' ? null : previous.error,
      health: fresh.status === 'running' && previous.url === fresh.url ? previous.health : 'not checked',
    };
    // While `up` is in flight a not-yet-running row stays "starting".
    if (previous.pending === 'up' && fresh.status !== 'running') {
      return { ...fresh, ...kept, status: 'starting', detail: 'Up requested' };
    }
    if (previous.status === 'error' && fresh.detail === 'Not created yet') {
      return { ...fresh, ...kept, status: 'error', detail: previous.detail };
    }
    return { ...fresh, ...kept };
  }

  // projects: [{ configPath, projectId, config, origin }] in the order they were opened.
  // records: instance records from `gamecompose ls --json` (see docs/instances.md).
  function buildSandboxState(projects, records, previous = EMPTY, at = null) {
    const prevRows = previous.rows || {};
    const list = Array.isArray(records) ? records : [];
    const claimed = new Set();
    const groups = [];
    const order = [];
    const rows = {};
    for (const project of projects) {
      const services = project.config && typeof project.config.services === 'object' && project.config.services
        ? project.config.services : {};
      const mine = list.filter((record) => record.project === project.projectId
        || (record.manifest && record.manifest === project.configPath));
      mine.forEach((record) => claimed.add(record));
      const ids = [...new Set(mine.map((record) => record.instance))].sort(compareInstances);
      const placeholder = ids.length === 0;
      if (placeholder) ids.push(DEFAULT_INSTANCE);
      for (const instance of ids) {
        const names = Object.keys(services);
        for (const record of mine) {
          if (record.instance === instance && !names.includes(record.service)) names.push(record.service);
        }
        const rowKeys = [];
        for (const name of names) {
          const key = rowKey(project.configPath, instance, name);
          const record = mine.find((item) => item.instance === instance && item.service === name);
          const fresh = emptyRow(key, project, instance, describeService(name, services[name]));
          if (record) {
            const mapped = mapRuntimeState(record.state);
            Object.assign(fresh, {
              container: record.container,
              status: mapped.status,
              detail: mapped.detail,
              url: mapped.status === 'running' ? record.url : null,
            });
          }
          rows[key] = Object.freeze(carry(prevRows[key], fresh));
          rowKeys.push(key);
          order.push(key);
        }
        groups.push(Object.freeze({
          key: groupKey(project.configPath, instance),
          configPath: project.configPath,
          instance,
          placeholder,
          rowKeys: Object.freeze(rowKeys),
        }));
      }
    }
    const others = Object.freeze(list.filter((record) => !claimed.has(record)).map((record) => Object.freeze({ ...record })));
    return Object.freeze({
      projects: Object.freeze([...projects]),
      groups: Object.freeze(groups),
      order: Object.freeze(order),
      rows: Object.freeze(rows),
      others,
      checkedAt: at ?? previous.checkedAt ?? null,
    });
  }

  function patchRows(state, keys, patch) {
    const rows = { ...state.rows };
    for (const key of keys) {
      if (!rows[key]) continue;
      const current = rows[key];
      rows[key] = Object.freeze({ ...current, ...(typeof patch === 'function' ? patch(current) : patch) });
    }
    return Object.freeze({ ...state, rows: Object.freeze(rows) });
  }

  function targets(state, keys) {
    return (Array.isArray(keys) ? keys : []).filter((key) => state.rows[key]);
  }

  function reduceSuccess(state, event) {
    const keys = targets(state, event.keys);
    const done = { pending: null, lastAction: event.operation, lastActionAt: event.at };
    if (event.operation === 'logs') {
      const logs = parseLogsOutput(event.output);
      const tail = (row) => (logs[row.service] ?? row.logs).slice(-MAX_LOG_CHARS);
      const unchanged = keys.every((key) => tail(state.rows[key]) === state.rows[key].logs && !state.rows[key].logsError);
      if (event.quiet && unchanged) return state;
      return patchRows(state, keys, (row) => ({ ...(event.quiet ? {} : done), logs: tail(row), logsError: null }));
    }
    if (event.operation === 'status') {
      const parsed = parseStatusOutput(event.output);
      return patchRows(state, keys, (row) => {
        const entry = parsed[row.service];
        if (!entry) return { pending: null };
        const mapped = mapRuntimeState(entry.state);
        return { pending: null, status: mapped.status, detail: mapped.detail, url: mapped.status === 'running' ? entry.url : null, error: null };
      });
    }
    if (event.operation === 'up') {
      // `up` returning is not proof of a running sandbox; the Kiri listing decides.
      return patchRows(state, keys, { ...done, status: 'starting', detail: 'Up finished; checking Kiri', error: null });
    }
    const removed = event.operation === 'down';
    return patchRows(state, keys, {
      ...done,
      status: 'stopped',
      detail: removed ? 'Removed; saves and user data kept' : 'Stopped',
      url: null,
      health: 'not checked',
      error: null,
    });
  }

  function reduceFailure(state, event) {
    const keys = targets(state, event.keys);
    const base = { pending: null, lastAction: event.operation, lastActionAt: event.at };
    if (event.operation === 'logs') return patchRows(state, keys, { ...(event.quiet ? {} : base), logsError: event.error });
    if (event.operation === 'status' || (event.error && event.error.cancelled)) {
      const detail = event.error && event.error.cancelled ? `${event.operation} cancelled; press Refresh status` : 'Status unavailable';
      return patchRows(state, keys, { ...base, status: 'unknown', detail, url: null, error: event.error });
    }
    return patchRows(state, keys, { ...base, status: 'error', detail: `${event.operation} failed`, url: null, error: event.error });
  }

  function reduceSandboxes(state, event) {
    switch (event.type) {
      case 'listing':
        return buildSandboxState(event.projects, event.records, state, event.at);
      case 'action-start': {
        if (!OPERATIONS.includes(event.operation)) return state;
        const patch = { pending: event.operation };
        if (event.operation === 'up') Object.assign(patch, { status: 'starting', detail: 'Up requested', error: null });
        return patchRows(state, targets(state, event.keys), patch);
      }
      case 'action-success':
        return reduceSuccess(state, event);
      case 'action-failure':
        return reduceFailure(state, event);
      case 'health':
        return patchRows(state, [event.key], (row) => (row.status === 'running' ? { health: event.health } : {}));
      default:
        return state;
    }
  }

  function summarize(state) {
    const counts = Object.fromEntries(STATUSES.map((status) => [status, 0]));
    for (const key of state.order) counts[state.rows[key].status] += 1;
    return Object.freeze({ total: state.order.length, ...counts });
  }

  function resourcesLabel(spec) {
    const cpu = spec.cpus === null ? '—' : `${spec.cpus} CPU`;
    return `${cpu} · ${spec.memory ?? '—'}`;
  }

  function isBusy(state, keys = state.order) {
    return keys.some((key) => state.rows[key] && state.rows[key].pending);
  }

  function groupFor(state, key) {
    return state.groups.find((group) => group.rowKeys.includes(key)) || null;
  }

  return Object.freeze({
    STATUSES, STATUS_LABELS, OPERATIONS, RUNTIME_STATES, DEFAULT_INSTANCE, INSTANCE_ID,
    mapRuntimeState, parseStatusOutput, parseLogsOutput, describeService,
    rowKey, groupKey, compareInstances,
    createSandboxState, buildSandboxState, reduceSandboxes, summarize, resourcesLabel, isBusy, groupFor,
  });
}));
