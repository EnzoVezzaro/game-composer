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
  const status = root.GCStudioStatus || null;
  const art = root.GCPixelArt || null;
  // New Studio copy goes through i18n when it is loaded; English otherwise.
  const tr = (key, fallback, vars = {}) => {
    const t = root.GCi18n && root.GCi18n.t;
    const text = t ? t(key, vars) : key;
    const out = text && text !== key ? text : fallback;
    return String(out).replace(/\{([^}]+)\}/g, (_, name) => String(vars[name] ?? ''));
  };
  const translator = (key, vars) => tr(key, status ? status.FALLBACK[key] || key : key, vars);
  const locale = () => (root.GCi18n && root.GCi18n.getLocale ? root.GCi18n.getLocale() : 'en');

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
    others: el('sandbox-others'),
    othersList: el('sandbox-others-list'),
    detailTitle: el('detail-title'),
    detailStatus: el('detail-status'),
    detailSub: el('detail-sub'),
    detailConfig: el('detail-config'),
    refreshLogs: el('refresh-logs'),
    logNote: el('log-note'),
    detailLog: el('detail-log'),
    studioReadiness: el('studio-readiness'),
    studioRecent: el('studio-recent'),
    studioRecentList: el('studio-recent-list'),
    studioActive: el('studio-active'),
    studioActiveList: el('studio-active-list'),
    stageCounts: el('stage-counts'),
    inspector: el('world-inspector'),
    inspectorConfig: el('world-inspector-config'),
  };

  let state = {
    view: 'project',
    runtime: null,
    templates: [],
    projects: [], // open projects, in the order they were opened
    openingId: null,
    projectError: null,
    sandboxes: model.createSandboxState(),
    selected: null, // row key
    actionError: null,
    notice: '',
    creating: {}, // configPath -> true while "New instance" runs
    openedAt: {}, // configPath -> ms when this session opened or restored it
    kiri: { status: 'unknown', count: 0 }, // last Kiri listing result
    registry: { status: 'unknown', count: 0 }, // set by the shell from registry.catalog
    menuOpen: null, // configPath whose recent-row menu is open
  };
  let logTimer = null;
  const inFlight = new Map(); // row key -> request it waits on
  let followInFlight = false;
  let refreshSeq = 0;
  let restored = false;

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
    else if (match) container.querySelector(`[data-focus-key="${key.split('|')[0]}|select"]`)?.focus();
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

  function projectFor(configPath) {
    return state.projects.find((project) => project.configPath === configPath) || null;
  }

  function addProject(project) {
    const projects = projectFor(project.configPath)
      ? state.projects.map((item) => (item.configPath === project.configPath ? project : item))
      : [...state.projects, project];
    return projects;
  }

  // Opening adds a project; projects already open stay open with their sandboxes.
  async function openProject(opener, id) {
    if (state.openingId) return;
    setState({ openingId: id || 'file', projectError: null });
    try {
      const project = await opener();
      if (!project) { setState({ openingId: null }); return; }
      const projects = addProject(project);
      const sandboxes = model.buildSandboxState(projects, currentRecords(), state.sandboxes);
      const first = sandboxes.order.find((key) => sandboxes.rows[key].configPath === project.configPath);
      const openedAt = { ...state.openedAt, [project.configPath]: Date.now() };
      setState({ openingId: null, projects, sandboxes, openedAt, selected: first || state.selected, actionError: null, notice: '', view: 'sandboxes' });
      el('sandboxes-title').focus();
      refresh();
    } catch (error) {
      setState({ openingId: null, projectError: describeError(error) });
    }
  }

  async function closeProject(configPath) {
    try { await desktop.closeProject(configPath); } catch { /* the renderer copy is what matters here */ }
    const projects = state.projects.filter((project) => project.configPath !== configPath);
    const sandboxes = model.buildSandboxState(projects, currentRecords(), state.sandboxes);
    setState({
      projects,
      sandboxes,
      menuOpen: null,
      selected: sandboxes.rows[state.selected] ? state.selected : sandboxes.order[0] || null,
      notice: 'Project closed here. Its sandboxes keep running in Kiri until you stop them.',
    });
  }

  function openTemplateIds() {
    return new Set(state.projects.filter((project) => project.origin?.kind === 'template').map((project) => project.origin.id));
  }

  function coverImage(seed, kind, className) {
    if (!art) return null;
    return node('img', { className, src: art.dataUri(art.coverSvg(seed, kind)), alt: '', 'aria-hidden': 'true' });
  }

  function icon(name, extra = '') {
    return node('span', { className: `icon icon-${name} ${extra}`.trim(), 'aria-hidden': 'true' });
  }

  // Featured templates: every template from templates/README.md as a card
  // with a procedural pixel cover. Title, description and platforms are the
  // template's own; nothing is invented.
  function renderTemplates() {
    ui.templatesEmpty.hidden = state.templates.length > 0;
    const open = openTemplateIds();
    const items = state.templates.map((template) => {
      const loading = state.openingId === template.id;
      const isOpen = open.has(template.id);
      const button = node('button', {
        type: 'button',
        className: 'template',
        'aria-current': isOpen ? 'true' : null,
        'aria-busy': loading ? 'true' : null,
        'aria-label': tr('home.openTemplate', `Open template ${template.title}`, { name: template.title }),
        disabled: Boolean(state.openingId) || !runtimeReady(),
        dataset: { id: template.id, focusKey: `${template.id}|select` },
        onClick: () => (isOpen ? goView('sandboxes') : openProject(() => desktop.openTemplate(template.id), template.id)),
      }, [
        node('span', { className: 'template-cover' }, [
          coverImage(template.id, 'template', 'template-art'),
          node('span', { className: 'template-number', text: template.number, 'aria-hidden': 'true' }),
          node('span', { className: 'template-kind', text: tr('home.kindTemplate', 'Template') }),
          node('span', { className: 'template-state', text: loading ? tr('home.templateOpening', 'Opening…') : isOpen ? tr('home.templateOpen', 'Open') : '' }),
        ].filter(Boolean)),
        node('span', { className: 'template-body' }, [
          node('span', { className: 'template-title', text: template.title }),
          node('span', { className: 'template-desc', text: template.description }),
          icon('arrow', 'template-arrow'),
        ]),
        node('span', { className: 'template-tags' }, template.platforms.map((platform) => node('span', { className: 'tag', text: platform }))),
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
    const count = state.projects.length;
    ui.projectStatus.textContent = busy
      ? 'Opening and validating the manifest…'
      : checking ? 'Checking the Python environment…'
        : !ready ? 'Projects open once the Python setup above is fixed.'
          : count === 1 ? `Open: ${state.projects[0].configPath}`
            : count > 1 ? `${count} projects open. Open more to run them side by side.` : '';
    renderError(state.projectError, ui.projectError, ui.projectErrorTitle, ui.projectErrorNext, ui.projectErrorDetail);
    renderTemplates();
    renderStudioHome();
  }

  // Studio home reads only state this renderer already owns (plus the
  // registry status the shell reports from registry.catalog). No source is
  // invented; chip text comes from studio-status.js.
  function homeChips() {
    if (status) return status.homeChips({ runtime: state.runtime, registry: state.registry, projects: state.projects.length }, translator);
    const runtime = state.runtime;
    const runtimeState = !runtime || runtime.checking ? 'checking' : runtime.ok ? 'ok' : 'error';
    return [
      { key: 'runtime', state: runtimeState, icon: runtimeState === 'ok' ? 'check' : 'clock', text: runtimeState === 'ok' ? 'Runtime ready' : runtimeState === 'error' ? 'Runtime needs setup' : 'Checking runtime' },
      { key: 'registry', state: state.registry.status, icon: 'cube', text: `Registry ${state.registry.status}` },
      { key: 'projects', state: state.projects.length ? 'ok' : 'unknown', icon: 'globe', text: `${state.projects.length} projects` },
    ];
  }

  function closeMenus() {
    if (state.menuOpen) setState({ menuOpen: null });
  }

  function recentRow(project) {
    const name = project.config?.name ?? 'Project';
    const opened = state.openedAt[project.configPath];
    const when = status && opened ? status.relativeTime(opened, Date.now(), locale(), translator) : '';
    const menuOpen = state.menuOpen === project.configPath;
    const firstRow = state.sandboxes.order.map((key) => state.sandboxes.rows[key]).find((row) => row && row.configPath === project.configPath);
    const menuItems = [
      node('button', { type: 'button', role: 'menuitem', text: tr('home.menuWorlds', 'Open worlds'), dataset: { focusKey: `${project.configPath}|menu-worlds` }, onClick: () => { setState({ menuOpen: null }); goView('sandboxes'); } }),
      firstRow ? node('button', {
        type: 'button', role: 'menuitem', text: tr('home.menuEdit', 'Edit manifest'),
        onClick: () => { setState({ menuOpen: null }); root.GCStudio?.navigate?.(`sandbox/${encodeURIComponent(project.configPath)}#${firstRow.instance}`); },
      }) : null,
      node('button', { type: 'button', role: 'menuitem', className: 'danger', text: tr('home.menuClose', 'Close project'), onClick: () => closeProject(project.configPath) }),
    ].filter(Boolean);
    const menu = node('div', { className: 'menu', role: 'menu', 'aria-label': tr('home.moreFor', `More actions for ${name}`, { name }), hidden: !menuOpen }, menuItems);
    const toggle = node('button', {
      type: 'button',
      className: 'icon-button',
      'aria-haspopup': 'menu',
      'aria-expanded': menuOpen ? 'true' : 'false',
      'aria-label': tr('home.moreFor', `More actions for ${name}`, { name }),
      dataset: { focusKey: `${project.configPath}|menu` },
      onClick: () => setState({ menuOpen: menuOpen ? null : project.configPath }),
    }, [icon('kebab')]);
    return node('div', { className: 'recent-row', dataset: { project: project.configPath } }, [
      coverImage(project.configPath, 'template', 'recent-thumb') || node('span', { className: 'recent-thumb', 'aria-hidden': 'true' }),
      node('span', { className: 'recent-body' }, [
        node('span', { className: 'project-title', text: name }),
        node('span', { className: 'recent-meta', text: when ? `${tr('home.opened', `Opened ${when}`, { time: when })} · ${project.configPath}` : project.configPath }),
      ]),
      node('button', {
        type: 'button', className: 'open-pill',
        'aria-label': `Open worlds for ${name}`,
        dataset: { focusKey: `${project.configPath}|open` },
        onClick: () => goView('sandboxes'),
      }, [icon('play'), node('span', { text: tr('home.open', 'Open') })]),
      node('span', { className: 'kebab' }, [toggle, menu]),
    ]);
  }

  function renderStudioHome() {
    if (!ui.studioReadiness) return;
    ui.studioReadiness.replaceChildren(...homeChips().map((chip) => node('span', {
      className: 'status-chip', dataset: { state: chip.state, label: chip.key },
    }, [icon(chip.icon), node('span', { text: chip.text })])));

    ui.studioRecent.hidden = state.projects.length === 0;
    preserveFocus(ui.studioRecentList, () => ui.studioRecentList.replaceChildren(...state.projects.map(recentRow)));

    const active = state.sandboxes.order
      .map((key) => state.sandboxes.rows[key])
      .filter((row) => row && row.container && row.status !== 'stopped');
    ui.studioActive.hidden = active.length === 0;
    ui.studioActiveList.replaceChildren(...active.slice(0, 8).map((row) => node('div', { className: 'recent-row' }, [
      coverImage(`${row.configPath}#${row.service}`, 'console', 'recent-thumb') || node('span', { className: 'recent-thumb', 'aria-hidden': 'true' }),
      node('span', { className: 'recent-body' }, [
        node('span', { className: 'project-title', text: `${row.service} #${row.instance}` }),
        node('span', { className: 'recent-meta', text: row.url || projectLabel(row.configPath) }),
      ]),
      pill(row.status),
      node('button', {
        type: 'button', className: 'button small', text: 'Inspect',
        'aria-label': `Inspect ${row.service} #${row.instance}`,
        onClick: () => { setState({ selected: row.key }); goView('sandboxes'); },
      }),
    ])));
  }

  // ---------- Kiri listing ----------

  function currentRecords() {
    const s = state.sandboxes;
    const records = [...s.others];
    for (const key of s.order) {
      const row = s.rows[key];
      if (!row.container) continue;
      const project = projectFor(row.configPath);
      records.push({
        container: row.container, project: project ? project.projectId : '', instance: row.instance, service: row.service,
        manifest: row.configPath, state: row.status === 'running' ? 'running' : 'exited', url: row.url,
      });
    }
    return records;
  }

  // Reads every instance from Kiri. Only the newest refresh may apply its result.
  async function refresh({ quiet = false } = {}) {
    const seq = ++refreshSeq;
    try {
      const records = await desktop.listSandboxes();
      if (seq !== refreshSeq) return null;
      const sandboxes = model.reduceSandboxes(state.sandboxes, { type: 'listing', projects: state.projects, records, at: Date.now() });
      setState({
        sandboxes,
        kiri: { status: 'ok', count: Array.isArray(records) ? records.length : 0 },
        selected: sandboxes.rows[state.selected] ? state.selected : sandboxes.order[0] || null,
        ...(quiet ? {} : { notice: `Status read from Kiri at ${formatTime(Date.now())}.` }),
      });
      probeHealth();
      return records;
    } catch (error) {
      if (seq !== refreshSeq) return null;
      const described = describeError(error);
      setState({ kiri: { status: 'error', count: 0 }, actionError: { ...described, operation: 'status', target: null }, notice: `Status failed at ${formatTime(Date.now())}.` });
      return null;
    }
  }

  // After an app restart, reopen every project that still owns a sandbox in Kiri.
  async function restoreFromKiri() {
    if (restored || !runtimeReady()) return;
    restored = true;
    const records = await refresh({ quiet: true });
    if (!records) return;
    const manifests = [...new Set(records.map((record) => record.manifest).filter(Boolean))];
    let projects = state.projects;
    const openedAt = { ...state.openedAt };
    for (const manifest of manifests) {
      if (projects.some((project) => project.configPath === manifest)) continue;
      try {
        const restoredProject = await desktop.restoreProject(manifest);
        projects = [...projects, restoredProject];
        openedAt[restoredProject.configPath] = Date.now();
      } catch {
        // A manifest that moved or no longer validates stays under "Other sandboxes".
      }
    }
    if (projects !== state.projects) {
      setState({ projects, openedAt, notice: `Reopened ${projects.length} project${projects.length === 1 ? '' : 's'} with sandboxes in Kiri.` });
      await refresh({ quiet: true });
    }
  }

  // ---------- Sandboxes ----------

  const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  function projectLabel(configPath) {
    const project = projectFor(configPath);
    return project ? (project.config?.name ?? 'Project') : configPath;
  }

  function targetLabel(target) {
    if (!target) return 'all sandboxes';
    const where = `${projectLabel(target.configPath)} #${target.newInstance ? 'new' : target.instance}`;
    return target.services && target.services.length ? `${target.services.join(', ')} in ${where}` : where;
  }

  // target: { configPath, instance | newInstance, services } — one project instance.
  function keysFor(target) {
    if (target.newInstance) return [];
    const group = state.sandboxes.groups.find((item) => item.configPath === target.configPath && item.instance === target.instance);
    if (!group) return [];
    if (!target.services || !target.services.length) return [...group.rowKeys];
    return group.rowKeys.filter((key) => target.services.includes(state.sandboxes.rows[key].service));
  }

  function request(operation, target) {
    return {
      operation,
      configPath: target.configPath,
      services: target.services || [],
      ...(target.newInstance ? { newInstance: true } : { instance: target.instance }),
    };
  }

  // quiet: background refresh (log follow) that must not disable controls or move focus.
  async function runAction(operation, target, { quiet = false } = {}) {
    const keys = keysFor(target);
    const at = () => Date.now();
    if (quiet) {
      try {
        const result = await desktop.runLifecycle(request(operation, target));
        const output = result && typeof result === 'object' ? result.output : String(result ?? '');
        setState({ sandboxes: model.reduceSandboxes(state.sandboxes, { type: 'action-success', operation, keys, output, quiet, at: at() }) });
      } catch (error) {
        setState({ sandboxes: model.reduceSandboxes(state.sandboxes, { type: 'action-failure', operation, keys, error: describeError(error), quiet, at: at() }) });
      }
      return;
    }
    const pending = { operation, target };
    for (const key of keys) inFlight.set(key, pending);
    if (target.newInstance) setState({ creating: { ...state.creating, [target.configPath]: true } });
    setState({
      sandboxes: model.reduceSandboxes(state.sandboxes, { type: 'action-start', operation, keys, at: at() }),
      notice: `${capital(operation)} requested for ${targetLabel(target)}…`,
    });
    const release = () => {
      for (const [key, value] of inFlight) if (value === pending) inFlight.delete(key);
      if (target.newInstance) {
        const creating = { ...state.creating };
        delete creating[target.configPath];
        state = { ...state, creating };
      }
    };
    try {
      const result = await desktop.runLifecycle(request(operation, target));
      const output = result && typeof result === 'object' ? result.output : String(result ?? '');
      release();
      const label = target.newInstance && result?.instance ? targetLabel({ ...target, newInstance: false, instance: result.instance }) : targetLabel(target);
      setState({
        sandboxes: model.reduceSandboxes(state.sandboxes, { type: 'action-success', operation, keys, output, at: at() }),
        actionError: operation === 'logs' ? state.actionError : null,
        notice: `${capital(operation)} finished for ${label} at ${formatTime(at())}.`,
      });
    } catch (error) {
      const described = describeError(error);
      release();
      setState({
        sandboxes: model.reduceSandboxes(state.sandboxes, { type: 'action-failure', operation, keys, error: described, at: at() }),
        actionError: { ...described, operation, target },
        notice: `${capital(operation)} failed for ${targetLabel(target)} at ${formatTime(at())}.`,
      });
    }
    if (operation !== 'logs') await refresh({ quiet: true });
  }

  // Toolbar actions run once per instance of every open project, in parallel,
  // so each instance keeps its own request, result and Cancel.
  async function runEverywhere(operation) {
    const groups = state.sandboxes.groups.filter((group) => projectFor(group.configPath));
    await Promise.all(groups.map((group) => runAction(operation, { configPath: group.configPath, instance: group.instance, services: [] })));
    // Each instance reported on its own; sum them up so the last one does not hide the rest.
    const failed = groups.filter((group) => group.rowKeys.some((key) => state.sandboxes.rows[key]?.lastAction === operation && state.sandboxes.rows[key]?.status === 'error'));
    const count = (n) => `${n} instance${n === 1 ? '' : 's'}`;
    setState({
      notice: failed.length
        ? `${capital(operation)} failed for ${count(failed.length)} of ${count(groups.length)} at ${formatTime(Date.now())}.`
        : `${capital(operation)} finished for ${count(groups.length)} at ${formatTime(Date.now())}.`,
    });
  }

  async function probeHealth() {
    for (const key of state.sandboxes.order) {
      const row = state.sandboxes.rows[key];
      if (!row || row.status !== 'running' || !row.url) continue;
      const { health } = await desktop.probeSandbox(row.url);
      setState({ sandboxes: model.reduceSandboxes(state.sandboxes, { type: 'health', key, health }) });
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

  // Counts shown beside the voxel stage are the same Kiri-derived counts as the
  // summary strip; the stage never invents a metric.
  // The Kiri chip reports the last listing call itself: unknown before the
  // first read, ready (with the record count) after a successful one, and
  // unavailable when the listing failed.
  function renderKiriHud() {
    const hud = el('hud-kiri');
    if (!hud) return;
    const view = status ? status.kiriHud(state.kiri, translator)
      : { state: state.kiri.status, text: state.kiri.status === 'ok' ? `Kiri: ready · ${state.kiri.count} in listing` : state.kiri.status === 'error' ? 'Kiri: unavailable' : 'Kiri: unknown' };
    hud.dataset.state = view.state;
    const text = el('hud-kiri-text');
    if (text) text.textContent = view.text;
  }

  function renderStage() {
    if (!ui.stageCounts) return;
    const counts = model.summarize(state.sandboxes);
    const items = [['total', counts.total]];
    for (const status of model.STATUSES) items.push([status, counts[status]]);
    ui.stageCounts.replaceChildren(...items.flatMap(([key, value]) => [
      node('dt', { text: key }),
      node('dd', { dataset: { status: key === 'total' ? undefined : key }, text: String(value) }),
    ]));
  }

  function cancelRequest(key) {
    const pending = inFlight.get(key);
    if (pending && desktop.cancelLifecycle) desktop.cancelLifecycle(request(pending.operation, pending.target));
  }

  function rowTarget(row) {
    return { configPath: row.configPath, instance: row.instance, services: [row.service] };
  }

  function actionButton(label, operation, row, variant = '') {
    const who = `${row.service} #${row.instance} in ${projectLabel(row.configPath)}`;
    const focusKey = `${row.key}|${operation}`;
    const pending = inFlight.get(row.key);
    if (row.pending === operation && pending && pending.target.services.length === 1) {
      return node('button', {
        type: 'button', className: 'button small', 'aria-label': `Cancel ${label.toLowerCase()} for ${who}`,
        dataset: { focusKey }, text: 'Cancel', onClick: () => cancelRequest(row.key),
      });
    }
    return node('button', {
      type: 'button',
      className: `button small ${variant}`.trim(),
      disabled: Boolean(row.pending) || null,
      'aria-label': `${label} ${who}`,
      dataset: { focusKey },
      text: row.pending === operation ? `${label}…` : label,
      onClick: () => {
        setState({ selected: row.key });
        runAction(operation, rowTarget(row));
      },
    });
  }

  function urlCell(row) {
    if (!row.url) {
      const port = row.spec.port === null ? '—' : `container :${row.spec.port}`;
      return node('td', { 'data-label': 'Port / URL' }, [
        node('span', { className: 'mono', text: port }),
        node('span', { className: 'cell-sub', text: 'host port assigned on start' }),
      ]);
    }
    const link = node('button', {
      type: 'button',
      className: 'link mono',
      text: row.url.replace(/^https?:\/\//, ''),
      'aria-label': `Open ${row.service} #${row.instance} player at ${row.url}`,
      dataset: { focusKey: `${row.key}|url` },
      onClick: () => desktop.openSandboxUrl(row.url),
    });
    return node('td', { 'data-label': 'Port / URL' }, [link]);
  }

  function groupButton(label, operation, group, variant = '') {
    const busy = model.isBusy(state.sandboxes, group.rowKeys);
    return node('button', {
      type: 'button',
      className: `button small ${variant}`.trim(),
      disabled: busy || null,
      'aria-label': `${label} instance #${group.instance} of ${projectLabel(group.configPath)}`,
      dataset: { focusKey: `${group.key}|group-${operation}` },
      text: label,
      onClick: () => runAction(operation, { configPath: group.configPath, instance: group.instance, services: [] }),
    });
  }

  function projectHeader(project) {
    const creating = Boolean(state.creating[project.configPath]);
    const count = state.sandboxes.groups.filter((group) => group.configPath === project.configPath && !group.placeholder).length;
    return node('tr', { className: 'project-row', dataset: { project: project.configPath } }, [
      node('th', { scope: 'rowgroup', colspan: '7' }, [
        node('span', { className: 'project-title', text: project.config?.name ?? 'Project' }),
        node('span', { className: 'group-sub', text: `${count} instance${count === 1 ? '' : 's'} · ${project.configPath}` }),
        node('span', { className: 'project-actions' }, [
          node('button', {
            type: 'button',
            className: 'button small primary',
            disabled: creating || null,
            'aria-label': `Start a new instance of ${project.config?.name ?? 'this project'}`,
            dataset: { focusKey: `${project.configPath}|new` },
            text: creating ? 'Starting…' : 'New instance',
            onClick: () => runAction('up', { configPath: project.configPath, newInstance: true, services: [] }),
          }),
          node('button', {
            type: 'button',
            className: 'button small',
            'aria-label': `Close ${project.config?.name ?? 'this project'}; its sandboxes keep running`,
            dataset: { focusKey: `${project.configPath}|close` },
            text: 'Close',
            onClick: () => closeProject(project.configPath),
          }),
        ]),
      ]),
    ]);
  }

  function instanceHeader(group) {
    const rows = group.rowKeys.map((key) => state.sandboxes.rows[key]);
    const running = rows.filter((row) => row.status === 'running').length;
    return node('tr', { className: 'instance-row', dataset: { group: group.key } }, [
      node('th', { scope: 'rowgroup', colspan: '6' }, [
        node('span', { className: 'instance-id mono', text: `#${group.instance}` }),
        node('span', { className: 'group-sub', text: group.placeholder ? 'not started yet' : `${running}/${rows.length} running` }),
      ]),
      node('td', { className: 'row-actions' }, [
        groupButton('Up', 'up', group, 'primary'),
        groupButton('Stop', 'stop', group),
        groupButton('Down', 'down', group, 'danger'),
      ]),
    ]);
  }

  function serviceRow(row, index) {
    const selected = state.selected === row.key;
    const select = node('button', {
      type: 'button',
      className: 'row-select',
      'aria-pressed': selected ? 'true' : 'false',
      dataset: { index: String(index), focusKey: `${row.key}|select` },
      onClick: () => setState({ selected: row.key }),
    }, [
      node('span', { className: 'row-name', text: row.service }),
      node('span', { className: 'row-sub', text: `${row.spec.platform} · ${row.spec.game}` }),
    ]);
    const statusDetail = row.error ? row.error.title : row.detail;
    return node('tr', { className: selected ? 'selected' : '', dataset: { name: row.service, key: row.key, instance: row.instance } }, [
      node('th', { scope: 'row', 'data-label': 'Sandbox' }, [select]),
      node('td', { 'data-label': 'Status' }, [pill(row.status), node('span', { className: 'cell-sub', text: statusDetail })]),
      node('td', { 'data-label': 'Resources', className: 'mono', text: model.resourcesLabel(row.spec) }),
      urlCell(row),
      node('td', { 'data-label': 'Health', text: row.health }),
      node('td', { 'data-label': 'Last action', className: 'mono' }, [
        node('span', { text: row.lastAction ? `${row.lastAction} · ${formatTime(row.lastActionAt)}` : '—' }),
      ]),
      node('td', { className: 'row-actions', 'data-label': 'Actions' }, [
        actionButton('Up', 'up', row, 'primary'),
        actionButton('Stop', 'stop', row),
        actionButton('Logs', 'logs', row),
        actionButton('Down', 'down', row, 'danger'),
      ]),
    ]);
  }

  function renderRows() {
    const out = [];
    let index = 0;
    for (const project of state.projects) {
      out.push(projectHeader(project));
      for (const group of state.sandboxes.groups.filter((item) => item.configPath === project.configPath)) {
        out.push(instanceHeader(group));
        for (const key of group.rowKeys) out.push(serviceRow(state.sandboxes.rows[key], index++));
      }
    }
    preserveFocus(ui.rows, () => ui.rows.replaceChildren(...out));
  }

  // Sandboxes Kiri reports for projects not open here (another checkout, or
  // created before instance labels). Listed read-only; ones with a known
  // manifest can be opened to manage them.
  function renderOthers() {
    const others = state.sandboxes.others;
    ui.others.hidden = others.length === 0;
    const items = others.map((record) => node('li', { className: 'other' }, [
      node('span', { className: 'mono', text: record.container }),
      pill(model.mapRuntimeState(record.state).status),
      node('span', { className: 'cell-sub', text: record.manifest || 'manifest unknown (made by an older version)' }),
      record.manifest ? node('button', {
        type: 'button', className: 'button small', text: 'Open project',
        'aria-label': `Open the project that owns ${record.container}`,
        onClick: () => openProject(() => desktop.restoreProject(record.manifest), null),
      }) : node('span'),
    ]));
    ui.othersList.replaceChildren(...items);
  }

  function renderDetail() {
    const row = state.selected ? state.sandboxes.rows[state.selected] : null;
    ui.refreshLogs.disabled = !row || Boolean(row.pending) || !row.container;
    if (!row) {
      ui.detailTitle.textContent = 'Select a sandbox';
      ui.detailSub.textContent = '';
      ui.detailConfig.replaceChildren();
      ui.detailLog.hidden = true;
      ui.logNote.textContent = 'Logs appear here after you load them.';
      return;
    }
    const spec = row.spec;
    ui.detailTitle.textContent = `${spec.name} #${row.instance}`;
    ui.detailStatus.dataset.status = row.status;
    ui.detailStatus.textContent = model.STATUS_LABELS[row.status];
    ui.detailSub.textContent = row.error ? `${row.error.title}. ${row.error.next}` : row.detail;
    const fields = [
      ['Project', projectLabel(row.configPath)],
      ['Instance', `#${row.instance}`],
      ['Container', row.container || 'not created'],
      ['URL', row.url || '—'],
      ['Console', spec.model ? `${spec.platform} (${spec.model})` : spec.platform],
      ['Game', spec.game],
      ['Emulator', spec.emulator],
      ['Resources', model.resourcesLabel(spec)],
      ['Container port', spec.port === null ? '—' : String(spec.port)],
      ['Output', `video ${spec.video} · audio ${spec.audio}`],
      ['Network', spec.network],
      ['Gamepads', spec.gamepads === null ? '—' : String(spec.gamepads)],
      ['Restart', spec.restart],
      ['Depends on', spec.dependsOn.length ? spec.dependsOn.join(', ') : 'none'],
      ['Saves', row.instance === model.DEFAULT_INSTANCE ? spec.saves : `.gamecomposer/instances/${row.instance}/${String(spec.saves).replace(/^\.\//, '')}`],
    ];
    ui.detailConfig.replaceChildren(...fields.flatMap(([term, value]) => [node('dt', { text: term }), node('dd', { text: value })]));
    // Operational facts: declared values are labelled, measured values come from
    // Kiri/health only. Kiri does not expose an uptime number, so we say so.
    if (ui.inspector) {
      ui.inspector.hidden = false;
      const facts = [
        ['Kiri state', row.status === 'error' ? 'error (voxel: failed)' : model.STATUS_LABELS[row.status]],
        ['Declared CPUs', String(spec.cpus === null || spec.cpus === undefined ? '—' : spec.cpus)],
        ['Declared memory', String(spec.memory || '—')],
        ['Uptime', 'not reported by Kiri'],
        ['Container port', spec.port === null ? '— (assigned on start)' : String(spec.port)],
        ['Player URL', row.url || '— (no running container)'],
        ['Health probe', row.health],
        ['Logs', row.logs ? `${row.logs.length} characters loaded` : 'not loaded'],
        ['Lifecycle', 'up · status · logs · stop · down · up --new'],
      ];
      ui.inspectorConfig.replaceChildren(...facts.flatMap(([term, value]) => [
        node('dt', { text: term }),
        node('dd', { className: /Declared/.test(term) ? 'declared' : '', text: value }),
      ]));
    }
    const hasLogs = Boolean(row.logs);
    ui.detailLog.hidden = !hasLogs;
    if (hasLogs && ui.detailLog.textContent !== row.logs) {
      ui.detailLog.textContent = row.logs;
      ui.detailLog.scrollTop = ui.detailLog.scrollHeight;
    }
    ui.logNote.textContent = row.logsError
      ? `Logs unavailable: ${row.logsError.title}. ${row.logsError.next}`
      : !row.container ? 'No container yet, so there are no logs. Press Up to start it.'
        : row.status === 'running' ? `Following logs every ${LOG_POLL_MS / 1000} s while running.`
          : hasLogs ? 'Showing the last loaded logs.' : 'No logs loaded. Press Refresh logs to read them.';
  }

  function syncLogPolling() {
    const row = state.selected ? state.sandboxes.rows[state.selected] : null;
    const follow = state.view === 'sandboxes' && row && row.status === 'running';
    if (follow && !logTimer) {
      logTimer = root.setInterval(() => {
        const current = state.selected ? state.sandboxes.rows[state.selected] : null;
        if (current && !current.pending && current.status === 'running' && !followInFlight) {
          followInFlight = true;
          runAction('logs', rowTarget(current), { quiet: true }).finally(() => { followInFlight = false; });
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
    const open = state.projects.length > 0;
    const busy = model.isBusy(state.sandboxes);
    ui.sandboxEmpty.hidden = open;
    ui.layout.hidden = !open;
    ui.summary.hidden = !open;
    ui.refreshStatus.disabled = !runtimeReady();
    for (const button of [ui.upAll, ui.stopAll, ui.downAll]) button.disabled = !open || busy;
    ui.retryAction.disabled = !state.actionError || (state.actionError.target ? model.isBusy(state.sandboxes, keysFor(state.actionError.target)) : false);
    const count = state.projects.length;
    ui.sandboxesSub.textContent = !open
      ? 'Open a project to see its sandboxes.'
      : count === 1 ? `${state.projects[0].config?.name ?? 'Project'} · ${state.projects[0].configPath}`
        : `${count} projects · ${plural(state.sandboxes.groups.filter((group) => !group.placeholder).length, 'instance')}`;
    ui.notice.textContent = state.notice;
    const error = state.actionError;
    renderError(error ? { ...error, title: `${capital(error.operation)}: ${error.title}` } : null,
      ui.sandboxError, ui.sandboxErrorTitle, ui.sandboxErrorNext, ui.sandboxErrorDetail);
    renderOthers();
    if (!open) return;
    renderSummary();
    renderStage();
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
    const count = state.projects.length;
    ui.projectName.textContent = count === 0 ? 'No project open'
      : count === 1 ? (state.projects[0].config?.name ?? 'Project') : `${count} projects`;
    ui.projectName.dataset.hasProject = count === 0 ? 'false' : 'true';
  }

  function render() {
    renderNav();
    renderKiriHud();
    renderRuntime();
    renderProject();
    renderSandboxes();
    syncLogPolling();
    if (root.GCStudio && typeof root.GCStudio.onRendererChange === 'function') root.GCStudio.onRendererChange(snapshot());
  }

  // A read-only projection for the shell: the voxel stage receives only real
  // Kiri-derived rows, mapped to the module's five-state vocabulary.
  function snapshot() {
    const instances = state.sandboxes.order.map((key) => {
      const row = state.sandboxes.rows[key];
      return {
        key: row.key,
        project: projectLabel(row.configPath),
        instance: row.instance,
        service: row.service,
        name: row.spec?.name || row.service,
        status: row.status === 'error' ? 'failed' : row.status,
      };
    });
    return {
      view: state.view,
      runtime: state.runtime,
      projects: state.projects.map((project) => ({ name: project.config?.name ?? 'Project', configPath: project.configPath, projectId: project.projectId })),
      templates: state.templates,
      instances,
      selected: state.selected,
      counts: model.summarize(state.sandboxes),
      rows: state.sandboxes.rows,
    };
  }

  // Route through the single shell when it is loaded so its panel, rail and
  // breadcrumb stay in step; fall back to the local switch (Node tests).
  function goView(view) {
    if (root.GCStudio && typeof root.GCStudio.navigate === 'function') root.GCStudio.navigate(view);
    else showView(view);
  }

  // 'shell' hides both live views while the shell shows a routed destination.
  function showView(view) {
    setState({ view });
    if (view === 'project' || view === 'sandboxes') el(view === 'project' ? 'project-title' : 'sandboxes-title').focus();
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
      setState({ selected: target.closest('tr').dataset.key });
    });
  }

  async function startup() {
    await checkRuntime(false);
    await restoreFromKiri();
  }

  function init() {
    if (!desktop) {
      ui.projectStatus.textContent = 'The desktop bridge did not load, so projects cannot be opened in this window.';
      ui.openFile.disabled = true;
      return;
    }
    ui.navProject.addEventListener('click', () => goView('project'));
    ui.navSandboxes.addEventListener('click', () => goView('sandboxes'));
    ui.goProject.addEventListener('click', () => goView('project'));
    ui.runtimeChip.addEventListener('click', () => { goView('project'); checkRuntime(true).then(restoreFromKiri); });
    ui.recheckRuntime.addEventListener('click', () => checkRuntime(true).then(restoreFromKiri));
    ui.copyCommand.addEventListener('click', copyCommand);
    ui.openFile.addEventListener('click', () => openProject(() => desktop.openProject(), null));
    ui.refreshStatus.addEventListener('click', () => refresh());
    ui.upAll.addEventListener('click', () => runEverywhere('up'));
    ui.stopAll.addEventListener('click', () => runEverywhere('stop'));
    ui.downAll.addEventListener('click', () => runEverywhere('down'));
    ui.retryAction.addEventListener('click', () => {
      const failed = state.actionError;
      if (!failed) return;
      if (failed.target) runAction(failed.operation, failed.target);
      else refresh();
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
    ui.refreshLogs.addEventListener('click', () => {
      const row = state.selected ? state.sandboxes.rows[state.selected] : null;
      if (row) runAction('logs', rowTarget(row));
    });
    for (const [id, route] of [['quick-create', 'wizard'], ['quick-discover', 'registry'], ['quick-worlds', 'sandboxes']]) {
      el(id)?.addEventListener('click', () => {
        if (root.GCStudio && typeof root.GCStudio.navigate === 'function') root.GCStudio.navigate(route);
        else if (route === 'sandboxes') goView('sandboxes');
      });
    }
    el('edit-manifest')?.addEventListener('click', () => {
      const row = state.selected ? state.sandboxes.rows[state.selected] : null;
      if (root.GCStudio && row) root.GCStudio.navigate(`sandbox/${encodeURIComponent(row.configPath)}#${row.instance}`);
    });
    desktop.onTrayNavigate?.(async (request) => {
      if (!request || typeof request !== 'object') return;
      if (request.kind === 'newSandbox') { goView('project'); return; }
      if (!['sandbox', 'logs'].includes(request.kind) || typeof request.manifest !== 'string' || typeof request.instance !== 'string' || typeof request.service !== 'string') return;
      await refresh({ quiet: true });
      const row = Object.values(state.sandboxes.rows).find((item) => item.configPath === request.manifest && item.instance === request.instance && item.service === request.service);
      goView('sandboxes');
      if (row) {
        setState({ selected: row.key });
        if (request.kind === 'logs') runAction('logs', rowTarget(row));
      }
    });
    initKeyboard();
    if (typeof doc.addEventListener === 'function') {
      // Escape or a click elsewhere closes an open recent-project menu and
      // returns focus to its toggle.
      doc.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || !state.menuOpen) return;
        const key = `${state.menuOpen}|menu`;
        setState({ menuOpen: null });
        [...ui.studioRecentList.querySelectorAll('[data-focus-key]')].find((item) => item.dataset.focusKey === key)?.focus();
      });
      doc.addEventListener('click', (event) => {
        if (state.menuOpen && !(event.target && event.target.closest && event.target.closest('.kebab'))) closeMenus();
      });
    }
    render();
    startup();
    loadTemplates();
  }

  // The single shell drives these entry points; nothing here adds a second
  // navigation system or a new IPC channel.
  if (root.GCStudio === undefined) root.GCStudio = {};
  Object.assign(root.GCStudio, {
    snapshot,
    showView,
    refresh,
    checkRuntime,
    // Settings > Re-detect: main has already re-run the Python check, so this
    // reads that fresh result into the runtime chip and re-lists Kiri for the
    // Kiri chip (restoring projects if the runtime just became ready).
    refreshRuntimeChips: async () => {
      await checkRuntime(false);
      await restoreFromKiri();
      if (runtimeReady()) await refresh({ quiet: true });
    },
    selectRow: (key) => setState({ selected: key }),
    openTemplate: (id) => openProject(() => desktop?.openTemplate(id), id),
    openProjectFile: () => openProject(() => desktop?.openProject(), null),
    onRendererChange: null,
    isReady: () => runtimeReady(),
    // The shell reports the registry.catalog outcome; the chip shows it as is.
    setRegistryStatus: (registry) => setState({ registry: { status: String(registry?.status || 'unknown'), count: Number(registry?.count) || 0 } }),
    rerender: () => render(),
  });

  init();
}(typeof window !== 'undefined' ? window : null));
