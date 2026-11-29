// Worlds actions: which controls a sandbox row, instance or project offers for
// its real Kiri state, what a destructive confirmation says, and how the
// status filter narrows the list. DOM-free (UMD) so it is tested in Node.
// Nothing here talks to Kiri; it only reads rows built by sandbox-model.js.
(function defineWorldsActions(root, factory) {
  'use strict';
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else if (root) root.GCWorldsActions = api;
}(typeof window !== 'undefined' ? window : null, () => {
  'use strict';

  const FILTERS = Object.freeze(['all', 'running', 'starting', 'stopped', 'error', 'unknown']);
  // Operations that interrupt or hide running work always ask first.
  const CONFIRM = Object.freeze(['stop', 'down', 'close', 'stop-all', 'down-all', 'restart']);

  const freeze = (list) => Object.freeze(list.filter(Boolean));

  // primary: the one action the state calls for. secondary: safe extras.
  // danger: interrupts or removes containers; each needs a confirmation.
  function serviceActions(row) {
    const created = Boolean(row && row.container);
    const status = row ? row.status : 'unknown';
    if (status === 'running') {
      return Object.freeze({
        primary: row.url ? 'open' : 'logs',
        secondary: freeze([row.url ? 'logs' : null, 'restart', row.url ? 'copy-url' : null, row.url ? 'phone' : null]),
        danger: freeze(['stop', 'down']),
      });
    }
    if (status === 'starting') {
      return Object.freeze({ primary: created ? 'logs' : null, secondary: freeze([]), danger: freeze(created ? ['stop', 'down'] : []) });
    }
    if (status === 'error') {
      return Object.freeze({ primary: 'up', secondary: freeze([created ? 'logs' : null]), danger: freeze(created ? ['stop', 'down'] : []) });
    }
    if (status === 'unknown') {
      return Object.freeze({ primary: 'refresh', secondary: freeze([created ? 'logs' : null, 'up']), danger: freeze(created ? ['stop', 'down'] : []) });
    }
    // stopped: a container may exist (exited) or not yet.
    return Object.freeze({ primary: 'up', secondary: freeze([created ? 'logs' : null]), danger: freeze(created ? ['down'] : []) });
  }

  // rows: the service rows of one instance.
  function groupActions(rows) {
    const list = Array.isArray(rows) ? rows : [];
    const live = list.filter((row) => row.status === 'running' || row.status === 'starting').length;
    const created = list.some((row) => row.container);
    const allRunning = list.length > 0 && list.every((row) => row.status === 'running');
    return Object.freeze({
      primary: allRunning ? null : 'up',
      danger: freeze([live ? 'stop' : null, created ? 'down' : null]),
      running: list.filter((row) => row.status === 'running').length,
      total: list.length,
    });
  }

  // The worst state wins, so a card never looks healthy while a service failed.
  function aggregateStatus(rows) {
    const list = Array.isArray(rows) ? rows : [];
    if (!list.length) return 'stopped';
    for (const status of ['error', 'starting', 'unknown']) if (list.some((row) => row.status === status)) return status;
    return list.some((row) => row.status === 'running') ? 'running' : 'stopped';
  }

  function needsConfirm(operation) {
    return CONFIRM.includes(operation);
  }

  // What a confirmation says, as i18n keys with English fallbacks. `who` names
  // the exact target ("nes #1 in console-duo"); `count` is how many services.
  const CONFIRM_COPY = Object.freeze({
    stop: ['worlds.confirmStopTitle', 'Stop {who}?', 'worlds.confirmStopBody', 'Stops {count} running service(s) of {who}. Containers and saves stay; Start runs them again.', 'worlds.actStop', 'Stop'],
    down: ['worlds.confirmDownTitle', 'Remove containers for {who}?', 'worlds.confirmDownBody', 'Stops and removes the containers of {who}. Saves and user data are kept; Start creates the containers again.', 'worlds.actDown', 'Remove containers'],
    restart: ['worlds.confirmRestartTitle', 'Restart {who}?', 'worlds.confirmRestartBody', 'Stops {who}, then starts it again. Players connected now are disconnected.', 'worlds.actRestart', 'Restart'],
    close: ['worlds.confirmCloseTitle', 'Close {who} in Kitty?', 'worlds.confirmCloseBody', 'Only hides the project here. Its sandboxes keep running in Kiri; open the project again to manage them.', 'worlds.actClose', 'Close project'],
    'stop-all': ['worlds.confirmStopAllTitle', 'Stop every sandbox?', 'worlds.confirmStopAllBody', 'Stops all {count} service(s) in every open project. Containers and saves stay.', 'worlds.confirmStopAll', 'Stop all'],
    'down-all': ['worlds.confirmDownAllTitle', 'Remove every container?', 'worlds.confirmDownAllBody', 'Stops and removes the containers of all {count} service(s) in every open project. Saves and user data are kept.', 'worlds.confirmDownAll', 'Remove all containers'],
  });

  function confirmCopy(operation, vars, tr) {
    const entry = CONFIRM_COPY[operation];
    if (!entry) return null;
    const say = typeof tr === 'function' ? tr : (_key, fallback, v) => fill(fallback, v);
    return Object.freeze({
      title: say(entry[0], entry[1], vars),
      body: say(entry[2], entry[3], vars),
      confirm: say(entry[4], entry[5], vars),
    });
  }

  function fill(text, vars = {}) {
    return String(text).replace(/\{([^}]+)\}/g, (_, name) => String(vars[name] ?? ''));
  }

  // Labels for every action id (i18n key, English fallback).
  const LABELS = Object.freeze({
    open: ['worlds.actOpen', 'Open player'],
    up: ['worlds.actStart', 'Start'],
    logs: ['worlds.actLogs', 'Logs'],
    restart: ['worlds.actRestart', 'Restart'],
    'copy-url': ['worlds.actCopyUrl', 'Copy address'],
    phone: ['worlds.actPhone', 'Phone controller'],
    refresh: ['worlds.refresh', 'Refresh status'],
    stop: ['worlds.actStop', 'Stop'],
    down: ['worlds.actDown', 'Remove containers'],
  });
  const BUSY = Object.freeze({
    up: ['worlds.busyUp', 'Starting…'],
    stop: ['worlds.busyStop', 'Stopping…'],
    down: ['worlds.busyDown', 'Removing…'],
    logs: ['worlds.busyLogs', 'Reading logs…'],
    status: ['worlds.busyStatus', 'Checking…'],
  });

  function label(action, tr) {
    const entry = LABELS[action] || [action, action];
    return typeof tr === 'function' ? tr(entry[0], entry[1]) : entry[1];
  }

  function busyLabel(operation, tr) {
    const entry = BUSY[operation] || ['worlds.busy', 'Working…'];
    return typeof tr === 'function' ? tr(entry[0], entry[1]) : entry[1];
  }

  function matchesFilter(row, filter) {
    return !filter || filter === 'all' || row.status === filter;
  }

  // Keeps groups and projects that still have a visible row.
  function visibleRows(state, filter) {
    return Object.freeze(state.order.filter((key) => matchesFilter(state.rows[key], filter)));
  }

  // "/Users/me/game/templates/10-console-duo/gamecomposer.yml" -> "…/10-console-duo/gamecomposer.yml"
  function shortPath(path) {
    const text = String(path || '');
    const parts = text.split(/[\\/]/).filter(Boolean);
    if (parts.length <= 2) return text;
    return `…/${parts.slice(-2).join('/')}`;
  }

  return Object.freeze({
    FILTERS, CONFIRM, LABELS, serviceActions, groupActions, aggregateStatus, needsConfirm,
    confirmCopy, label, busyLabel, matchesFilter, visibleRows, shortPath, fill,
  });
}));
