// Game Composer desktop renderer: DOM binding only. State logic lives in
// ui-core.js and sandbox-model.js, which are tested in Node.
(function initRenderer(root) {
  'use strict';
  if (!root || !root.document) return;

  const doc = root.document;
  const desktop = root.gameComposerDesktop;
  const { formatTime, describeError } = root.GCCore;
  const model = root.GCSandbox;
  const LOG_POLL_MS = 4000;
  const el = (id) => doc.getElementById(id);

  const ui = {
    navProject: el('nav-project'),
    navSandboxes: el('nav-sandboxes'),
    navCount: el('nav-sandbox-count'),
    rail: el('rail-nav'),
    projectName: el('project-name'),
    runtimeChip: el('runtime-chip'),
    runtimeChipText: el('runtime-chip-text'),
    runtimeBanner: el('runtime-banner'),
    runtimeBannerTitle: el('runtime-banner-title'),
    runtimeBannerMessage: el('runtime-banner-message'),
    runtimeCommand: el('runtime-command'),
    copyCommand: el('copy-command'),
    recheckRuntime: el('recheck-runtime'),
    viewProject: el('view-project'),
    viewSandboxes: el('view-sandboxes'),
    openFile: el('open-file'),
    projectStatus: el('project-status'),
    projectError: el('project-error'),
    projectErrorTitle: el('project-error-title'),
    projectErrorNext: el('project-error-next'),
    projectErrorDetail: el('project-error-detail'),
    templateList: el('template-list'),
    templatesEmpty: el('templates-empty'),
    sandboxesSub: el('sandboxes-sub'),
    refreshStatus: el('refresh-status'),
    upAll: el('up-all'),
    stopAll: el('stop-all'),
    downAll: el('down-all'),
    summary: el('summary'),
    notice: el('sandbox-notice'),
    sandboxError: el('sandbox-error'),
    sandboxErrorTitle: el('sandbox-error-title'),
    sandboxErrorNext: el('sandbox-error-next'),
    sandboxErrorDetail: el('sandbox-error-detail'),
    retryAction: el('retry-action'),
    copyError: el('copy-error'),
    sandboxEmpty: el('sandbox-empty'),
    goProject: el('go-project'),
    layout: el('sandbox-layout'),
    rows: el('sandbox-rows'),
    detailTitle: el('detail-title'),
    detailStatus: el('detail-status'),
    detailSub: el('detail-sub'),
    detailConfig: el('detail-config'),
    refreshLogs: el('refresh-logs'),
    logNote: el('log-note'),
    detailLog: el('detail-log'),
  };

  let state = {
    view: 'project',
    runtime: null,
    templates: [],
    project: null,
    openingId: null,
    projectError: null,
    sandboxes: model.createSandboxState(null),
    selected: null,
    actionError: null,
    notice: '',
  };
  let logTimer = null;
  const inFlight = new Map(); // sandbox name -> { operation, names } of the request it waits on
  let followInFlight = false;

  function setState(patch) {
    if (Object.keys(patch).every((key) => state[key] === patch[key])) return;
    state = { ...state, ...patch };
    render();
  }

  function node(tag, props = {}, children = []) {
    const element = doc.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null || value === false) continue;
      if (key === 'text') element.textContent = value;
      else if (key === 'className') element.className = value;
      else if (key === 'dataset') Object.assign(element.dataset, value);
      else if (key === 'onClick') element.addEventListener('click', value);
      else element.setAttribute(key, value === true ? '' : String(value));
    }
    if (children.length) element.append(...children);
    return element;
  }

  // Lists are rebuilt on every render; keep keyboard focus on the same logical control.
  function preserveFocus(container, rebuild) {
    const active = doc.activeElement;
    const key = active && container.contains && container.contains(active) && active.dataset ? active.dataset.focusKey : null;
    rebuild();
    if (!key) return;
    const match = [...container.querySelectorAll('[data-focus-key]')].find((item) => item.dataset.focusKey === key);
    if (match && !match.disabled) match.focus();
    else if (match) container.querySelector(`[data-focus-key="${key.split(':')[0]}:select"]`)?.focus();
  }

  // ---------- Runtime (Python interpreter) ----------

  async function checkRuntime(force) {
    setState({ runtime: { checking: true } });
    try {
      setState({ runtime: await desktop.checkRuntime(force) });
    } catch (error) {
      const described = describeError(error);
      setState({ runtime: { ok: false, reason: 'error', message: described.message, command: '' } });
    }
  }

  function renderRuntime() {
    const runtime = state.runtime;
    const chipState = !runtime || runtime.checking ? 'checking' : runtime.ok ? 'ok' : 'error';
    ui.runtimeChip.dataset.state = chipState;
    ui.runtimeChipText.textContent = chipState === 'checking'
      ? 'Checking Python…'
      : runtime.ok ? `Python ${runtime.version} · ${runtime.source}` : 'Python setup needed';
    const showBanner = chipState === 'error';
    ui.runtimeBanner.hidden = !showBanner;
    if (showBanner) {
      ui.runtimeBannerTitle.textContent = runtime.reason === 'no-python' ? 'Python was not found' : 'Python packages are missing';
      ui.runtimeBannerMessage.textContent = runtime.reason === 'missing-deps'
        ? `${runtime.executable} cannot import ${runtime.missing.join(', ')}. Run this command once in a terminal, then press Check again.`
        : runtime.message;
      ui.runtimeCommand.textContent = runtime.command || '';
      ui.copyCommand.hidden = !runtime.command;
    }
    ui.recheckRuntime.disabled = chipState === 'checking';
  }

  async function copyCommand() {
    const text = ui.runtimeCommand.textContent;
    try {
      await root.navigator.clipboard.writeText(text);
      ui.copyCommand.textContent = 'Copied';
    } catch {
      const range = doc.createRange();
      range.selectNodeContents(ui.runtimeCommand);
      root.getSelection().removeAllRanges();
      root.getSelection().addRange(range);
      ui.copyCommand.textContent = 'Selected, press Cmd+C';
    }
    root.setTimeout(() => { ui.copyCommand.textContent = 'Copy command'; }, 2500);
  }

  // ---------- Project ----------

  async function loadTemplates() {
    try {
      setState({ templates: await desktop.listTemplates() });
    } catch (error) {
      setState({ templates: [], projectError: describeError(error) });
    }
  }

  async function openProject(opener, id) {
    if (state.openingId) return;
    setState({ openingId: id || 'file', projectError: null });
    try {
      const project = await opener();
      if (!project) { setState({ openingId: null }); return; }
      const sandboxes = model.createSandboxState(project.config);
      setState({
        openingId: null,
        project,
        sandboxes,
        selected: sandboxes.order[0] || null,
        actionError: null,
        notice: '',
        view: 'sandboxes',
      });
      el('sandboxes-title').focus();
      runAction('status');
    } catch (error) {
      setState({ openingId: null, projectError: describeError(error) });
    }
  }

  function renderTemplates() {
    ui.templatesEmpty.hidden = state.templates.length > 0;
    const openId = state.project?.origin?.kind === 'template' ? state.project.origin.id : null;
    const items = state.templates.map((template) => {
      const loading = state.openingId === template.id;
      const button = node('button', {
        type: 'button',
        className: 'template',
        'aria-current': openId === template.id ? 'true' : null,
        'aria-busy': loading ? 'true' : null,
        disabled: Boolean(state.openingId) || !runtimeReady(),
        dataset: { id: template.id, focusKey: `${template.id}:select` },
        onClick: () => openProject(() => desktop.openTemplate(template.id), template.id),
      }, [
        node('span', { className: 'template-number', text: template.number, 'aria-hidden': 'true' }),
        node('span', { className: 'template-body' }, [
          node('span', { className: 'template-title', text: template.title }),
          node('span', { className: 'template-desc', text: template.description }),
        ]),
        node('span', { className: 'template-tags' }, template.platforms.map((platform) => node('span', { className: 'tag', text: platform }))),
        node('span', { className: 'template-state', text: loading ? 'Opening…' : openId === template.id ? 'Open' : '' }),
      ]);
      return node('li', {}, [button]);
    });
    preserveFocus(ui.templateList, () => ui.templateList.replaceChildren(...items));
  }

  function runtimeReady() {
    return Boolean(state.runtime && state.runtime.ok);
  }

  function renderProject() {
    const busy = Boolean(state.openingId);
    const ready = runtimeReady();
    ui.openFile.disabled = busy || !ready;
    const checking = !state.runtime || state.runtime.checking;
    ui.projectStatus.textContent = busy
      ? 'Opening and validating the manifest…'
      : checking ? 'Checking the Python environment…'
        : !ready ? 'Projects open once the Python setup above is fixed.'
          : state.project ? `Open: ${state.project.configPath}` : '';
    renderError(state.projectError, ui.projectError, ui.projectErrorTitle, ui.projectErrorNext, ui.projectErrorDetail);
    renderTemplates();
  }

  // ---------- Sandboxes ----------

  const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

  function namesLabel(names) {
    return names && names.length ? names.join(', ') : 'all sandboxes';
  }

  // quiet: background refresh (log follow) that must not disable controls or move focus.
  async function runAction(operation, names = [], { quiet = false } = {}) {
    if (!state.project) return;
    const at = () => Date.now();
    if (quiet) {
      try {
        const result = await desktop.runLifecycle({ operation, services: names });
        const output = result && typeof result === 'object' ? result.output : String(result ?? '');
        setState({ sandboxes: model.reduceSandboxes(state.sandboxes, { type: 'action-success', operation, names, output, quiet, at: at() }) });
      } catch (error) {
        setState({ sandboxes: model.reduceSandboxes(state.sandboxes, { type: 'action-failure', operation, names, error: describeError(error), quiet, at: at() }) });
      }
      return;
    }
    const request = { operation, names };
    for (const name of names.length ? names : state.sandboxes.order) inFlight.set(name, request);
    setState({
      sandboxes: model.reduceSandboxes(state.sandboxes, { type: 'action-start', operation, names, at: at() }),
      notice: `${capital(operation)} requested for ${namesLabel(names)}…`,
    });
    const release = () => {
      for (const [name, value] of inFlight) if (value === request) inFlight.delete(name);
    };
    try {
      const result = await desktop.runLifecycle({ operation, services: names });
      const output = result && typeof result === 'object' ? result.output : String(result ?? '');
      release();
      setState({
        sandboxes: model.reduceSandboxes(state.sandboxes, { type: 'action-success', operation, names, output, at: at() }),
        actionError: operation === 'logs' ? state.actionError : null,
        notice: `${capital(operation)} finished for ${namesLabel(names)} at ${formatTime(at())}.`,
      });
      if (operation === 'up') runAction('status', names);
      if (operation === 'status') probeHealth();
    } catch (error) {
      const described = describeError(error);
      release();
      setState({
        sandboxes: model.reduceSandboxes(state.sandboxes, { type: 'action-failure', operation, names, error: described, at: at() }),
        actionError: { ...described, operation, names },
        notice: `${capital(operation)} failed for ${namesLabel(names)} at ${formatTime(at())}.`,
      });
    }
  }

  async function probeHealth() {
    for (const name of state.sandboxes.order) {
      const row = state.sandboxes.rows[name];
      if (row.status !== 'running' || !row.url) continue;
      const { health } = await desktop.probeSandbox(row.url);
      setState({ sandboxes: model.reduceSandboxes(state.sandboxes, { type: 'health', name, health }) });
    }
  }

  function renderSummary() {
    const counts = model.summarize(state.sandboxes);
    const items = [node('li', { className: 'summary-item total' }, [
      node('span', { className: 'summary-count', text: String(counts.total) }),
      node('span', { className: 'summary-label', text: counts.total === 1 ? 'sandbox' : 'sandboxes' }),
    ])];
    for (const status of model.STATUSES) {
      items.push(node('li', { className: 'summary-item', dataset: { status, zero: counts[status] === 0 ? 'true' : 'false' } }, [
        node('span', { className: 'summary-count', text: String(counts[status]) }),
        node('span', { className: 'summary-label', text: model.STATUS_LABELS[status] }),
      ]));
    }
    ui.summary.replaceChildren(...items);
  }

  function pill(status, extra = '') {
    return node('span', { className: 'pill', dataset: { status }, text: `${model.STATUS_LABELS[status]}${extra}` });
  }

  function cancelRequest(name) {
    const request = inFlight.get(name);
    if (request && desktop.cancelLifecycle) desktop.cancelLifecycle({ operation: request.operation, services: request.names });
  }

  function actionButton(label, operation, name, row, variant = '') {
    if (row.pending === operation && inFlight.has(name)) {
      return node('button', {
        type: 'button',
        className: 'button small',
        'aria-label': `Cancel ${label.toLowerCase()} for ${name}`,
        dataset: { focusKey: `${name}:${operation}` },
        text: 'Cancel',
        onClick: () => cancelRequest(name),
      });
    }
    return node('button', {
      type: 'button',
      className: `button small ${variant}`.trim(),
      disabled: Boolean(row.pending) || null,
      'aria-label': `${label} ${name}`,
      dataset: { focusKey: `${name}:${operation}` },
      text: row.pending === operation ? `${label}…` : label,
      onClick: () => {
        setState({ selected: name });
        runAction(operation, [name]);
      },
    });
  }

  function urlCell(row) {
    const port = row.spec.port === null ? '—' : `:${row.spec.port}`;
    if (!row.url) {
      return node('td', { 'data-label': 'Port / URL' }, [
        node('span', { className: 'mono', text: port }),
        node('span', { className: 'cell-sub', text: 'no URL until running' }),
      ]);
    }
    const link = node('button', {
      type: 'button',
      className: 'link mono',
      text: row.url.replace(/^https?:\/\//, ''),
      'aria-label': `Open ${row.spec.name} player at ${row.url}`,
      dataset: { focusKey: `${row.spec.name}:url` },
      onClick: () => desktop.openSandboxUrl(row.url),
    });
    return node('td', { 'data-label': 'Port / URL' }, [link]);
  }

  function renderRows() {
    const rows = state.sandboxes.order.map((name, index) => {
      const row = state.sandboxes.rows[name];
      const selected = state.selected === name;
      const select = node('button', {
        type: 'button',
        className: 'row-select',
        'aria-pressed': selected ? 'true' : 'false',
        dataset: { index: String(index), focusKey: `${name}:select` },
        onClick: () => setState({ selected: name }),
      }, [
        node('span', { className: 'row-name', text: name }),
        node('span', { className: 'row-sub', text: `${row.spec.platform} · ${row.spec.game}` }),
      ]);
      const statusDetail = row.error ? row.error.title : row.detail;
      return node('tr', { className: selected ? 'selected' : '', dataset: { name } }, [
        node('th', { scope: 'row', 'data-label': 'Sandbox' }, [select]),
        node('td', { 'data-label': 'Status' }, [pill(row.status), node('span', { className: 'cell-sub', text: statusDetail })]),
        node('td', { 'data-label': 'Resources', className: 'mono', text: model.resourcesLabel(row.spec) }),
        urlCell(row),
        node('td', { 'data-label': 'Health', text: row.health }),
        node('td', { 'data-label': 'Last action', className: 'mono' }, [
          node('span', { text: row.lastAction ? `${row.lastAction} · ${formatTime(row.lastActionAt)}` : '—' }),
        ]),
        node('td', { className: 'row-actions', 'data-label': 'Actions' }, [
          actionButton('Up', 'up', name, row, 'primary'),
          actionButton('Stop', 'stop', name, row),
          actionButton('Logs', 'logs', name, row),
          actionButton('Down', 'down', name, row, 'danger'),
        ]),
      ]);
    });
    preserveFocus(ui.rows, () => ui.rows.replaceChildren(...rows));
  }

  function renderDetail() {
    const row = state.selected ? state.sandboxes.rows[state.selected] : null;
    ui.refreshLogs.disabled = !row || Boolean(row.pending);
    if (!row) {
      ui.detailTitle.textContent = 'Select a sandbox';
      ui.detailSub.textContent = '';
      ui.detailConfig.replaceChildren();
      ui.detailLog.hidden = true;
      return;
    }
    const spec = row.spec;
    ui.detailTitle.textContent = spec.name;
    ui.detailStatus.dataset.status = row.status;
    ui.detailStatus.textContent = model.STATUS_LABELS[row.status];
    ui.detailSub.textContent = row.error ? `${row.error.title}. ${row.error.next}` : row.detail;
    const fields = [
      ['Console', spec.model ? `${spec.platform} (${spec.model})` : spec.platform],
      ['Game', spec.game],
      ['Emulator', spec.emulator],
      ['Resources', model.resourcesLabel(spec)],
      ['Port', spec.port === null ? '—' : String(spec.port)],
      ['Output', `video ${spec.video} · audio ${spec.audio}`],
      ['Network', spec.network],
      ['Gamepads', spec.gamepads === null ? '—' : String(spec.gamepads)],
      ['Restart', spec.restart],
      ['Depends on', spec.dependsOn.length ? spec.dependsOn.join(', ') : 'none'],
      ['Saves', spec.saves],
    ];
    ui.detailConfig.replaceChildren(...fields.flatMap(([term, value]) => [node('dt', { text: term }), node('dd', { text: value })]));
    const hasLogs = Boolean(row.logs);
    ui.detailLog.hidden = !hasLogs;
    if (hasLogs && ui.detailLog.textContent !== row.logs) {
      ui.detailLog.textContent = row.logs;
      ui.detailLog.scrollTop = ui.detailLog.scrollHeight;
    }
    ui.logNote.textContent = row.logsError
      ? `Logs unavailable: ${row.logsError.title}. ${row.logsError.next}`
      : row.status === 'running' ? `Following logs every ${LOG_POLL_MS / 1000} s while running.`
        : hasLogs ? 'Showing the last loaded logs.' : 'No logs loaded. Press Refresh logs to read them.';
  }

  function syncLogPolling() {
    const row = state.selected ? state.sandboxes.rows[state.selected] : null;
    const follow = state.view === 'sandboxes' && row && row.status === 'running';
    if (follow && !logTimer) {
      logTimer = root.setInterval(() => {
        const current = state.selected ? state.sandboxes.rows[state.selected] : null;
        if (current && !current.pending && !followInFlight) {
          followInFlight = true;
          runAction('logs', [state.selected], { quiet: true }).finally(() => { followInFlight = false; });
        }
      }, LOG_POLL_MS);
    } else if (!follow && logTimer) {
      root.clearInterval(logTimer);
      logTimer = null;
    }
  }

  function renderError(error, panel, title, next, detail) {
    panel.hidden = !error;
    if (!error) return;
    title.textContent = error.title;
    next.textContent = error.next;
    detail.textContent = error.code ? `${error.message} (${error.code})` : error.message;
  }

  function renderSandboxes() {
    const open = Boolean(state.project);
    const busy = model.isBusy(state.sandboxes);
    ui.sandboxEmpty.hidden = open;
    ui.layout.hidden = !open;
    ui.summary.hidden = !open;
    for (const button of [ui.refreshStatus, ui.upAll, ui.stopAll, ui.downAll, ui.retryAction]) button.disabled = !open || busy;
    ui.sandboxesSub.textContent = open
      ? `${state.project.config?.name ?? 'Project'} · ${state.project.configPath}`
      : 'Open a project to see its sandboxes.';
    ui.notice.textContent = state.notice;
    const error = state.actionError;
    renderError(error ? { ...error, title: `${capital(error.operation)}: ${error.title}` } : null,
      ui.sandboxError, ui.sandboxErrorTitle, ui.sandboxErrorNext, ui.sandboxErrorDetail);
    if (!open) return;
    renderSummary();
    renderRows();
    renderDetail();
  }

  // ---------- Shell ----------

  function renderNav() {
    const views = { project: [ui.navProject, ui.viewProject], sandboxes: [ui.navSandboxes, ui.viewSandboxes] };
    for (const [view, [button, section]] of Object.entries(views)) {
      const active = state.view === view;
      section.hidden = !active;
      if (active) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
    }
    const total = state.sandboxes.order.length;
    ui.navCount.hidden = total === 0;
    ui.navCount.textContent = String(total);
    ui.projectName.textContent = state.project ? (state.project.config?.name ?? 'Project') : 'No project open';
  }

  function render() {
    renderNav();
    renderRuntime();
    renderProject();
    renderSandboxes();
    syncLogPolling();
  }

  function showView(view) {
    setState({ view });
    el(view === 'project' ? 'project-title' : 'sandboxes-title').focus();
  }

  // Arrow keys move between rail buttons, and between rows in the sandbox table.
  function initKeyboard() {
    ui.rail.addEventListener('keydown', (event) => {
      if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      const buttons = [...ui.rail.querySelectorAll('button:not([disabled])')];
      const index = buttons.indexOf(doc.activeElement);
      if (index === -1) return;
      event.preventDefault();
      const last = buttons.length - 1;
      const forward = event.key === 'ArrowDown' || event.key === 'ArrowRight';
      const back = event.key === 'ArrowUp' || event.key === 'ArrowLeft';
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? last
        : forward ? Math.min(index + 1, last) : back ? Math.max(index - 1, 0) : index;
      buttons[next].focus();
    });
    ui.rows.addEventListener('keydown', (event) => {
      if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
      const current = doc.activeElement;
      if (!current || !current.classList || !current.classList.contains('row-select')) return;
      event.preventDefault();
      const selects = [...ui.rows.querySelectorAll('.row-select')];
      const index = selects.indexOf(current);
      const target = selects[event.key === 'ArrowDown' ? Math.min(index + 1, selects.length - 1) : Math.max(index - 1, 0)];
      target.focus();
      setState({ selected: target.closest('tr').dataset.name });
    });
  }

  function init() {
    if (!desktop) {
      ui.projectStatus.textContent = 'The desktop bridge did not load, so projects cannot be opened in this window.';
      ui.openFile.disabled = true;
      return;
    }
    ui.navProject.addEventListener('click', () => showView('project'));
    ui.navSandboxes.addEventListener('click', () => showView('sandboxes'));
    ui.goProject.addEventListener('click', () => showView('project'));
    ui.runtimeChip.addEventListener('click', () => { showView('project'); checkRuntime(true); });
    ui.recheckRuntime.addEventListener('click', () => checkRuntime(true));
    ui.copyCommand.addEventListener('click', copyCommand);
    ui.openFile.addEventListener('click', () => openProject(() => desktop.openProject(), null));
    ui.refreshStatus.addEventListener('click', () => runAction('status'));
    ui.upAll.addEventListener('click', () => runAction('up'));
    ui.stopAll.addEventListener('click', () => runAction('stop'));
    ui.downAll.addEventListener('click', () => runAction('down'));
    ui.retryAction.addEventListener('click', () => {
      const failed = state.actionError;
      if (failed) runAction(failed.operation, failed.names || []);
    });
    ui.copyError.addEventListener('click', async () => {
      const failed = state.actionError;
      if (!failed) return;
      const text = [`${failed.operation}: ${failed.title}`, failed.next, failed.message, failed.code || ''].filter(Boolean).join('\n');
      try {
        await root.navigator.clipboard.writeText(text);
        ui.copyError.textContent = 'Copied';
      } catch {
        ui.copyError.textContent = 'Copy failed';
      }
      root.setTimeout(() => { ui.copyError.textContent = 'Copy details'; }, 2500);
    });
    ui.refreshLogs.addEventListener('click', () => state.selected && runAction('logs', [state.selected]));
    initKeyboard();
    render();
    checkRuntime(false);
    loadTemplates();
  }

  init();
}(typeof window !== 'undefined' ? window : null));
