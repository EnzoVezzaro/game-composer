// Pure presentation for the menu bar item: snapshot -> badge, tooltip and an
// Electron menu template. No Electron import, so it is unit-testable in Node.

const NA = 'n/a';
const { PRODUCT_NAME } = require('./product.js');

function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return NA;
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = 0;
  // Binary steps, as Activity Monitor and Kiri's own limits ("512MiB") use.
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value >= 100 || unit === 0 ? Math.round(value) : Number(value.toFixed(1))} ${units[unit]}`;
}

function formatPercent(value) {
  if (!Number.isFinite(value)) return NA;
  return `${value < 10 ? value.toFixed(1) : Math.round(value)}%`;
}

function formatDuration(ms) {
  if (!Number.isFinite(ms)) return NA;
  const seconds = Math.floor(ms / 1000);
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days) return `${days}d ${hours}h`;
  if (hours) return `${hours}h ${minutes}m`;
  if (minutes) return `${minutes}m ${seconds % 60}s`;
  return `${seconds}s`;
}

function formatClock(ms) {
  if (!Number.isFinite(ms)) return NA;
  const date = new Date(ms);
  return [date.getHours(), date.getMinutes(), date.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
}

function truncate(text, max = 72) {
  const value = String(text ?? '').replace(/\s+/g, ' ').trim();
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function sandboxLabel(sandbox) {
  const instance = Number.parseInt(sandbox.instance, 10);
  return instance > 1 ? `${sandbox.name} #${instance}` : sandbox.name;
}

function trayState(snapshot) {
  if (!snapshot) return Object.freeze({ title: '', warning: false, tooltip: `${PRODUCT_NAME}: checking Kiri…` });
  const running = snapshot.totals?.running ?? 0;
  const errors = snapshot.totals?.error ?? 0;
  const unreachable = !snapshot.engine?.reachable;
  const warning = unreachable || errors > 0;
  const parts = [unreachable ? 'Kiri unreachable' : `${running} running`];
  if (!unreachable && errors) parts.push(`${errors} in error`);
  return Object.freeze({
    title: unreachable ? '' : (running > 0 ? String(running) : ''),
    warning,
    tooltip: `${PRODUCT_NAME}: ${parts.join(', ')}`,
  });
}

const info = (label) => ({ label, enabled: false });
const separator = () => ({ type: 'separator' });

function sandboxSubmenu(sandbox, actions) {
  const running = sandbox.status === 'running';
  const memory = sandbox.memoryBytes === null
    ? NA
    : `${formatBytes(sandbox.memoryBytes)}${Number.isFinite(sandbox.memoryLimitBytes) ? ` / ${formatBytes(sandbox.memoryLimitBytes)}` : ''}`;
  const items = [
    info(`Template: ${sandbox.template ?? NA}`),
    info(`Console: ${sandbox.service ?? NA}`),
    info(`Status: ${sandbox.status}`),
  ];
  if (running) {
    items.push(
      info(`Uptime: ${formatDuration(sandbox.uptimeMs)}`),
      info(`CPU: ${formatPercent(sandbox.cpuPercent)}`),
      info(`Memory: ${memory}`),
      info(`URL: ${sandbox.url ?? NA}`),
    );
  }
  if (sandbox.error) items.push(info(`Error: ${truncate(sandbox.error)}`));
  items.push(info(`Container: ${sandbox.container}`), separator());
  items.push(
    { id: `open-player:${sandbox.id}`, label: 'Open player', enabled: running && Boolean(sandbox.url), click: () => actions.openPlayer(sandbox) },
    { id: `show:${sandbox.id}`, label: 'Show in app', click: () => actions.showInApp(sandbox) },
    { id: `logs:${sandbox.id}`, label: 'Logs', click: () => actions.showLogs(sandbox) },
    separator(),
    { id: `stop:${sandbox.id}`, label: 'Stop', enabled: running, click: () => actions.stop(sandbox) },
    { id: `down:${sandbox.id}`, label: 'Down (remove container, keep saves)', click: () => actions.down(sandbox) },
  );
  return items;
}

function engineItems(snapshot) {
  const { engine, host } = snapshot;
  const items = [];
  if (engine.reachable) {
    items.push(info(`Kiri: reachable${engine.version ? ` · v${engine.version}` : ' · version n/a'}`));
    const vmMemory = Number.isFinite(engine.memoryTotalBytes) ? formatBytes(engine.memoryTotalBytes) : NA;
    items.push(info(`Kiri VM: ${engine.cpuCount ?? NA} CPUs · ${vmMemory} memory`));
    items.push(info(`Sandboxes memory: ${snapshot.sandboxMemoryBytes === null ? NA : formatBytes(snapshot.sandboxMemoryBytes)}`));
  } else {
    items.push(info('Kiri: unreachable'));
    if (engine.error) items.push(info(truncate(engine.error)));
  }
  // os.freemem() counts file cache as used on macOS, so say so.
  const cache = host?.memoryIncludesCache ? ' (incl. cache)' : '';
  items.push(info(`Host: CPU ${formatPercent(host?.cpuPercent)} · memory ${formatBytes(host?.memoryUsedBytes)} / ${formatBytes(host?.memoryTotalBytes)}${cache}`));
  return items;
}

function buildMenuTemplate(snapshot, actions, { refreshing = false, actionError = null } = {}) {
  const template = [];
  if (!snapshot) {
    template.push(info(PRODUCT_NAME), info('Checking Kiri…'));
  } else {
    const state = trayState(snapshot);
    template.push(info(state.tooltip), info(`Updated ${formatClock(snapshot.at)}${refreshing ? ' · refreshing…' : ''}`), separator());
    template.push(...engineItems(snapshot), separator());

    const running = snapshot.sandboxes.filter((s) => s.status === 'running');
    const others = snapshot.sandboxes.filter((s) => s.status !== 'running');
    template.push(info(`Running sandboxes (${running.length})`));
    if (!snapshot.engine.reachable) template.push(info('Sandbox list unavailable while Kiri is unreachable'));
    else if (!running.length) template.push(info('No running sandboxes'));
    for (const sandbox of running) {
      template.push({
        id: `sandbox:${sandbox.id}`,
        label: `${sandboxLabel(sandbox)}${sandbox.service && sandbox.service !== sandbox.name ? ` · ${sandbox.service}` : ''} · ${formatDuration(sandbox.uptimeMs)} · CPU ${formatPercent(sandbox.cpuPercent)} · ${formatBytes(sandbox.memoryBytes)}`,
        submenu: sandboxSubmenu(sandbox, actions),
      });
    }
    if (others.length) {
      template.push({
        id: 'others',
        label: `Other sandboxes (${others.length})`,
        submenu: others.map((sandbox) => ({
          id: `sandbox:${sandbox.id}`,
          label: `${sandboxLabel(sandbox)} · ${sandbox.status}`,
          submenu: sandboxSubmenu(sandbox, actions),
        })),
      });
    }
    template.push(separator());
    const { totals } = snapshot;
    template.push(info(`Totals: ${totals.running} running · ${totals.stopped} stopped · ${totals.error} error${totals.other ? ` · ${totals.other} other` : ''}`));
    const recent = [...snapshot.recentErrors];
    if (actionError) recent.unshift(actionError);
    if (recent.length) {
      template.push(info('Recent errors'));
      for (const entry of recent.slice(0, 3)) template.push(info(`${formatClock(entry.at)}  ${truncate(`${entry.source}: ${entry.message}`, 64)}`));
    }
  }
  template.push(
    separator(),
    { id: 'open-app', label: `Open ${PRODUCT_NAME}`, click: () => actions.openApp() },
    { id: 'new-sandbox', label: 'New sandbox…', click: () => actions.newSandbox() },
    { id: 'refresh', label: 'Refresh', click: () => actions.refresh() },
    separator(),
    { id: 'quit', label: `Quit ${PRODUCT_NAME}`, role: actions.quit ? undefined : 'quit', click: actions.quit ? () => actions.quit() : undefined },
  );
  return template;
}

// Strips click handlers so a template can be compared as plain data.
function describeTemplate(template) {
  return template.map((item) => {
    if (item.type === 'separator') return '---';
    const entry = { label: item.label };
    if (item.enabled === false) entry.enabled = false;
    if (item.submenu) entry.submenu = describeTemplate(item.submenu);
    return entry;
  });
}

module.exports = {
  buildMenuTemplate,
  describeTemplate,
  trayState,
  formatBytes,
  formatPercent,
  formatDuration,
  formatClock,
  sandboxLabel,
  NA,
};
