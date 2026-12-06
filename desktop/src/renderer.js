// Game Composer desktop renderer: DOM binding only. State logic lives in
// ui-core.js and sandbox-model.js, which are tested in Node.
(function initRenderer(root) {
  'use strict';
  if (!root || !root.document) return;

  const doc = root.document;
  const desktop = root.gameComposerDesktop;
  const phonePad = desktop && root.KittyPhonePad && typeof desktop.startPhonePad === 'function'
    ? root.KittyPhonePad.create({ desktop, document: root.document }) : null;
  const { formatTime, describeError } = root.GCCore;
  const model = root.GCSandbox;
  const acts = root.GCWorldsActions;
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
    projectErrorRecovery: el('project-error-recovery'),
    dismissProjectError: el('dismiss-project-error'),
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
    missingManifestHelp: el('missing-manifest-help'),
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
    kiriRead: el('kiri-read'),
    kiriReadText: el('kiri-read-text'),
    filterEmpty: el('filter-empty'),
    detailActions: el('detail-actions'),
    confirm: el('worlds-confirm'),
    confirmTitle: el('worlds-confirm-title'),
    confirmBody: el('worlds-confirm-body'),
    confirmOk: el('worlds-confirm-ok'),
    confirmCancel: el('worlds-confirm-cancel'),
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
    menuOpen: null, // open overflow menu: a configPath (Studio home) or a Worlds menu id
    filter: 'all', // Worlds status filter, driven by the count chips
    confirm: null, // { operation, copy, onConfirm, opener } while a confirmation is open
    copied: null, // focus key of the copy control that just succeeded
    refreshing: false, // a Kiri listing call is in flight
  };
  let logTimer = null;
  const inFlight = new Map(); // row key -> request it waits on
  let followInFlight = false;
  let refreshSeq = 0;
  let restored = false;
  let closedDuringRestore = null;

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
      const issue = describeError(error);
      const missing = issue.code === 'PROJECT_MANIFEST_MISSING';
      const projectError = missing ? {
        ...issue,
        title: tr('home.missingManifest', 'Project manifest missing'),
        next: tr('home.missingManifestHelp', 'If the manifest moved, use Open file in Studio. If you restore it at the listed path, refresh Worlds.'),
      } : issue;
      setState({ openingId: null, projectError });
      if (missing) {
        if (state.view === 'sandboxes') goView('project');
        if (state.view === 'project') ui.dismissProjectError.focus();
        refresh({ quiet: true });
      }
    }
  }

  async function closeProject(configPath) {
    closedDuringRestore?.add(configPath);
    try { await desktop.closeProject(configPath); } catch { /* the renderer copy is what matters here */ }
    const projects = state.projects.filter((project) => project.configPath !== configPath);
    const sandboxes = model.buildSandboxState(projects, currentRecords(), state.sandboxes);
    setState({
      projects,
      sandboxes,
      menuOpen: null,
      selected: sandboxes.rows[state.selected] ? state.selected : sandboxes.order[0] || null,
      notice: tr('worlds.projectClosed', 'Project closed here. Its sandboxes keep running in Kiri until you stop them.'),
    });
  }

  function openTemplateIds() {
    return new Set(state.projects.filter((project) => project.origin?.kind === 'template').map((project) => project.origin.id));
  }

  // First-boot screenshots of running sandboxes, keyed "<configPath>#<service>".
  // Main captures each one once (sandbox-preview.cjs); the pixel cover stays
  // the fallback until a screenshot exists.
  const previews = new Map();
  const previewAsked = new Set();
  const previewCapturing = new Set();
  const previewKey = (configPath, service) => `${configPath}#${service}`;
  function previewFor(configPath, service) { return previews.get(previewKey(configPath, service)) || null; }
  function projectPreview(configPath) {
    for (const [key, uri] of previews) if (key.startsWith(`${configPath}#`)) return uri;
    return null;
  }
  async function ensurePreview(row, healthy) {
    if (!row?.configPath || !row?.service) return;
    const key = previewKey(row.configPath, row.service);
    if (previews.has(key)) return;
    if (!previewAsked.has(key) && typeof desktop.getSandboxPreview === 'function') {
      previewAsked.add(key);
      const saved = await desktop.getSandboxPreview(row.configPath, row.service).catch(() => null);
      if (saved) { previews.set(key, saved); setState({ previewCount: previews.size }); return; }
    }
    if (!healthy || !row.url || previewCapturing.has(key) || typeof desktop.captureSandboxPreview !== 'function') return;
    previewCapturing.add(key);
    try {
      const shot = await desktop.captureSandboxPreview(row.configPath, row.service, row.url).catch(() => null);
      if (shot) { previews.set(key, shot); setState({ previewCount: previews.size }); }
    } finally { previewCapturing.delete(key); }
  }
  function previewImage(uri, className) {
    return uri ? node('img', { className: `${className} is-preview`, src: uri, alt: '', 'aria-hidden': 'true' }) : null;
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
      ? tr('home.opening', 'Opening and validating the manifest…')
      : checking ? tr('home.checkingPython', 'Checking the Python environment…')
        : !ready ? tr('home.needsPython', 'Projects open once the Python setup above is fixed.')
          : count === 1 ? tr('home.openPath', `Open: ${state.projects[0].configPath}`, { path: state.projects[0].configPath })
            : count > 1 ? tr('home.projectsOpen', `${count} projects open. Open more to run them side by side.`, { count }) : '';
    renderError(state.projectError, ui.projectError, ui.projectErrorTitle, ui.projectErrorNext, ui.projectErrorDetail);
    ui.projectErrorRecovery.hidden = state.projectError?.code !== 'PROJECT_MANIFEST_MISSING';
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
      previewImage(projectPreview(project.configPath), 'recent-thumb') || coverImage(project.configPath, 'template', 'recent-thumb') || node('span', { className: 'recent-thumb', 'aria-hidden': 'true' }),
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
      previewImage(previewFor(row.configPath, row.service), 'recent-thumb') || coverImage(`${row.configPath}#${row.service}`, 'console', 'recent-thumb') || node('span', { className: 'recent-thumb', 'aria-hidden': 'true' }),
      node('span', { className: 'recent-body' }, [
        node('span', { className: 'project-title', text: `${row.service} #${row.instance}` }),
        node('span', { className: 'recent-meta', text: row.url || projectLabel(row.configPath) }),
      ]),
      pill(row.status),
      node('button', {
        type: 'button', className: 'button small', text: tr('home.inspect', 'Inspect'),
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
  // The "Last read from Kiri" line reports the outcome; quiet calls (after an
  // action, log follow, restore) do not mark the Refresh control busy.
  async function refresh({ quiet = false } = {}) {
    const seq = ++refreshSeq;
    if (!quiet) setState({ refreshing: true });
    try {
      const records = await desktop.listSandboxes();
      if (seq !== refreshSeq) return null;
      const at = Date.now();
      const sandboxes = model.reduceSandboxes(state.sandboxes, { type: 'listing', projects: state.projects, records, at });
      setState({
        sandboxes,
        refreshing: false,
        kiri: { status: 'ok', count: Array.isArray(records) ? records.length : 0, at },
        selected: sandboxes.rows[state.selected] ? state.selected : sandboxes.order[0] || null,
        ...(quiet || state.actionError?.operation !== 'status' ? {} : { actionError: null }),
      });
      probeHealth();
      return records;
    } catch (error) {
      if (seq !== refreshSeq) return null;
      const described = describeError(error);
      const at = Date.now();
      setState({ refreshing: false, kiri: { status: 'error', count: 0, at }, actionError: { ...described, operation: 'status', target: null }, notice: `Status failed at ${formatTime(at)}.` });
      return null;
    }
  }

  // After an app restart, reopen every project that still owns a sandbox in Kiri.
  async function restoreFromKiri() {
    if (restored || !runtimeReady()) return;
    restored = true;
    const closedPaths = new Set();
    closedDuringRestore = closedPaths;
    try {
      const records = await refresh({ quiet: true });
      if (!records) return;
      const manifests = new Set(records.filter((record) => record?.manifest && !record.manifestMissing)
        .map((record) => record.manifest));
      const initiallyOpenPaths = new Set(state.projects.map((project) => project.configPath));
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
        // Merge only projects restored by this pass. Reusing the older snapshot
        // would also resurrect a project the user closed while Kiri was loading.
        const latestProjects = state.projects;
        const latestPaths = new Set(latestProjects.map((project) => project.configPath));
        const restoredProjects = projects.filter((project) =>
          !initiallyOpenPaths.has(project.configPath) && !closedPaths.has(project.configPath));
        const mergedProjects = [
          ...latestProjects,
          ...restoredProjects.filter((project) => !latestPaths.has(project.configPath)),
        ];
        const mergedOpenedAt = { ...openedAt, ...state.openedAt };
        setState({ projects: mergedProjects, openedAt: mergedOpenedAt, notice: mergedProjects.length === 1
          ? tr('worlds.reopenedOne', 'Reopened 1 project with sandboxes in Kiri.')
          : tr('worlds.reopened', `Reopened ${mergedProjects.length} projects with sandboxes in Kiri.`, { count: mergedProjects.length }) });
        await refresh({ quiet: true });
      }
    } finally {
      if (closedDuringRestore === closedPaths) closedDuringRestore = null;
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
        notice: opNotice('worlds.opFinished', operation, label, at()),
      });
    } catch (error) {
      const described = describeError(error);
      release();
      setState({
        sandboxes: model.reduceSandboxes(state.sandboxes, { type: 'action-failure', operation, keys, error: described, at: at() }),
        actionError: { ...described, operation, target },
        notice: opNotice('worlds.opFailed', operation, targetLabel(target), at()),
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
    const count = (n) => instances(n);
    setState({
      notice: failed.length
        ? tr('worlds.opFailedOf', `${capital(operation)} failed for ${count(failed.length)} of ${count(groups.length)} at ${formatTime(Date.now())}.`,
          { op: opLabel(operation), failed: count(failed.length), total: count(groups.length), time: formatTime(Date.now()) })
        : opNotice('worlds.opFinished', operation, count(groups.length), Date.now()),
    });
  }

  async function probeHealth() {
    for (const key of state.sandboxes.order) {
      const row = state.sandboxes.rows[key];
      if (!row || row.status !== 'running' || !row.url) continue;
      const { health } = await desktop.probeSandbox(row.url);
      setState({ sandboxes: model.reduceSandboxes(state.sandboxes, { type: 'health', key, health }) });
      ensurePreview(row, health === 'responding');
    }
  }

  // ---------- Worlds list (cards, rows, menus, confirmations) ----------

  const rel = (ms) => (status && ms ? status.relativeTime(ms, Date.now(), locale(), translator) : formatTime(ms));
  const worlds = root.GCWorldsView.create({
    node,
    icon,
    tr,
    model,
    actions: acts,
    inFlight,
    getState: () => state,
    projectLabel: (configPath) => projectLabel(configPath),
    rel,
    abs: (ms) => formatTime(ms),
    handlers: {
      select: (key) => setState({ selected: key, menuOpen: null }),
      act: (action, row) => serviceAction(action, row),
      groupAct: (op, group, rows) => groupAction(op, group, rows),
      newInstance: (project) => { setState({ menuOpen: null }); runAction('up', { configPath: project.configPath, newInstance: true, services: [] }); },
      askClose: (project) => askConfirm('close', { who: project.config?.name ?? 'Project', count: 0 }, () => closeProject(project.configPath)),
      editManifest: (project) => {
        const group = state.sandboxes.groups.find((item) => item.configPath === project.configPath);
        setState({ menuOpen: null });
        if (root.GCStudio && typeof root.GCStudio.navigate === 'function') root.GCStudio.navigate(`sandbox/${encodeURIComponent(project.configPath)}#${group ? group.instance : model.DEFAULT_INSTANCE}`);
      },
      copy: (text, focusKey) => copyText(text, focusKey),
      toggleMenu: (id) => setState({ menuOpen: state.menuOpen === id ? null : id }),
      cancel: (key) => cancelRequest(key),
      setFilter: (filter) => setState({ filter: state.filter === filter && filter !== 'all' ? 'all' : filter }),
    },
  });

  async function copyText(text, focusKey) {
    try {
      await root.navigator.clipboard.writeText(String(text));
      setState({ copied: focusKey });
      root.setTimeout(() => { if (state.copied === focusKey) setState({ copied: null }); }, 1800);
    } catch {
      setState({ notice: tr('worlds.copyFailed', `Copy failed. Select the text and press Cmd+C: ${text}`, { text }) });
    }
  }

  // One confirmation at a time, naming the exact target and consequence.
  // Cancel returns focus to the control that asked.
  function askConfirm(operation, vars, onConfirm) {
    const copy = acts.confirmCopy(operation, vars, tr);
    const opener = state.menuOpen ? `${state.menuOpen}|menu` : doc.activeElement;
    setState({ menuOpen: null, confirm: { operation, copy, onConfirm, opener } });
    ui.confirmCancel?.focus();
  }

  function settleConfirm(accepted) {
    const pending = state.confirm;
    if (!pending) return;
    setState({ confirm: null });
    if (accepted) { pending.onConfirm(); return; }
    if (typeof pending.opener === 'string') {
      const holders = [ui.rows, ui.detailActions].filter(Boolean);
      const match = holders.flatMap((holder) => [...holder.querySelectorAll('[data-focus-key]')]).find((item) => item.dataset.focusKey === pending.opener);
      if (match) match.focus();
    } else if (pending.opener && typeof pending.opener.focus === 'function') {
      pending.opener.focus();
    }
  }

  function renderConfirm() {
    if (!ui.confirm) return;
    const pending = state.confirm;
    ui.confirm.hidden = !pending;
    if (!pending) return;
    ui.confirmTitle.textContent = pending.copy.title;
    ui.confirmBody.textContent = pending.copy.body;
    ui.confirmOk.textContent = pending.copy.confirm;
    ui.confirmOk.className = pending.operation === 'close' || pending.operation === 'restart' ? 'button primary' : 'button danger solid';
  }

  async function restart(row) {
    const target = rowTarget(row);
    await runAction('stop', target);
    const after = state.sandboxes.rows[row.key];
    if (!after || after.status === 'error') return;
    await runAction('up', target);
    // Report the action the person chose, not its second half ("Up finished").
    if (!state.actionError) setState({ notice: opNotice('worlds.opFinished', 'restart', targetLabel(target), Date.now()) });
  }
  function opLabel(operation) { return tr(`worlds.op.${operation}`, capital(operation)); }
  function opNotice(key, operation, who, when) {
    const fallback = `${capital(operation)} ${key === 'worlds.opFailed' ? 'failed' : 'finished'} for ${who} at ${formatTime(when)}.`;
    return tr(key, fallback, { op: opLabel(operation), who, time: formatTime(when) });
  }
  function instances(n) {
    return n === 1 ? tr('worlds.instancesOne', '1 instance') : tr('worlds.instancesMany', `${n} instances`, { count: n });
  }

  // Row and detail-panel actions. Destructive ones confirm first.
  function serviceAction(action, row) {
    setState({ selected: row.key, menuOpen: null });
    const vars = { who: `${row.service} #${row.instance} in ${projectLabel(row.configPath)}`, count: 1 };
    if (action === 'open') { if (row.url) desktop.openSandboxUrl(row.url, { platform: row.platform }); return; }
    if (action === 'copy-url') { if (row.url) copyText(row.url, `${row.key}|copy`); return; }
    if (action === 'phone') {
      if (!row.url) return;
      // Default: the phone-pad dialog (internet link through a quick tunnel,
      // local network as the fallback). The item-187 LAN bridge stays as the
      // last resort when the dialog module or its bridge is missing.
      if (phonePad && typeof desktop.startPhonePad === 'function') {
        phonePad.open({ url: row.url, platform: row.platform, autoStart: true });
        return;
      }
      (async () => {
        try {
          const session = await desktop.startPhoneController(row.url);
          await desktop.openSandboxUrl(session.qrUrl);
          setState({ notice: `Phone controller ready at ${session.lanIp}:${session.port}. Scan the QR code in the browser that just opened.` });
        } catch (error) {
          setState({ notice: `Phone controller failed: ${error?.message || String(error)}` });
        }
      })();
      return;
    }
    if (action === 'refresh') { refresh(); return; }
    if (action === 'restart') { askConfirm('restart', vars, () => restart(row)); return; }
    if (acts.needsConfirm(action)) { askConfirm(action, vars, () => runAction(action, rowTarget(row))); return; }
    runAction(action, rowTarget(row));
  }

  function groupAction(op, group, rows) {
    const target = { configPath: group.configPath, instance: group.instance, services: [] };
    const live = rows.filter((row) => row.status === 'running' || row.status === 'starting').length;
    const vars = { who: `instance #${group.instance} of ${projectLabel(group.configPath)}`, count: op === 'stop' ? live : rows.length };
    if (acts.needsConfirm(op)) askConfirm(op, vars, () => runAction(op, target));
    else { setState({ menuOpen: null }); runAction(op, target); }
  }

  function everywhere(operation) {
    const rows = state.sandboxes.order.map((key) => state.sandboxes.rows[key]);
    const count = operation === 'stop' ? rows.filter((row) => row.status === 'running' || row.status === 'starting').length : rows.filter((row) => row.container).length;
    askConfirm(`${operation}-all`, { count }, () => runEverywhere(operation));
  }

  function renderSummary() {
    const counts = model.summarize(state.sandboxes);
    preserveFocus(ui.summary, () => ui.summary.replaceChildren(...worlds.summary(counts, state.filter)));
  }

  const statusText = (status) => tr(`status.${status === 'error' ? 'errorLabel' : status}`, model.STATUS_LABELS[status]);
  function pill(status, extra = '') {
    return node('span', { className: 'pill', dataset: { status }, text: `${statusText(status)}${extra}` });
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
      node('dt', { text: key === 'total' ? tr('stage.total', 'total') : statusText(key).toLowerCase() }),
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

  function renderRows() {
    const built = worlds.list(state.filter);
    preserveFocus(ui.rows, () => ui.rows.replaceChildren(...built.cards));
    if (ui.filterEmpty) {
      ui.filterEmpty.hidden = built.visible > 0 || state.filter === 'all';
      ui.filterEmpty.textContent = tr('worlds.filterEmpty', 'Nothing matches this filter.');
    }
  }

  // Sandboxes Kiri reports for projects not open here (another checkout, or
  // created before instance labels). Listed read-only; ones with a known
  // manifest can be opened to manage them.
  function renderOthers() {
    const others = state.sandboxes.others;
    ui.others.hidden = others.length === 0;
    ui.missingManifestHelp.hidden = !others.some((record) => record.manifestMissing);
    const items = others.map((record) => node('li', { className: 'other' }, [
      node('span', { className: 'mono', text: record.container }),
      pill(model.mapRuntimeState(record.state).status),
      node('span', { className: 'cell-sub', text: record.manifest || 'manifest unknown (made by an older version)' }),
      record.manifestMissing ? node('span', { className: 'cell-sub', text: tr('worlds.manifestMissing', 'Manifest missing') })
        : record.manifest ? node('button', {
          type: 'button', className: 'button small', text: tr('worlds.openProject', 'Open project'),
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
      ui.detailTitle.textContent = tr('worlds.selectSandbox', 'Select a sandbox');
      ui.detailSub.textContent = '';
      ui.detailConfig.replaceChildren();
      ui.detailActions?.replaceChildren();
      ui.detailLog.hidden = true;
      ui.logNote.textContent = 'Logs appear here after you load them.';
      return;
    }
    const spec = row.spec;
    ui.detailTitle.textContent = `${spec.name} #${row.instance}`;
    ui.detailStatus.dataset.status = row.status;
    ui.detailStatus.textContent = statusText(row.status);
    ui.detailSub.textContent = row.error ? `${row.error.title}. ${row.error.next}` : `${projectLabel(row.configPath)} · ${row.detail}`;
    if (ui.detailActions) {
      const controls = worlds.detailControls(row);
      const addressLine = row.url ? node('p', { className: 'detail-address' }, [
        node('span', { className: 'mono', text: row.url, title: row.url }),
        worlds.copyButton(row.url, `detail:${row.key}|copy`, tr('worlds.copyUrl', `Copy address ${row.url}`, { url: row.url })),
      ]) : null;
      const shot = previewImage(previewFor(row.configPath, row.service), 'detail-preview');
      preserveFocus(ui.detailActions, () => ui.detailActions.replaceChildren(...[shot, node('div', { className: 'detail-buttons' }, controls), addressLine].filter(Boolean)));
    }
    const fields = [
      ['Container', row.container || 'not created'],
      ['Console', spec.model ? `${spec.platform} (${spec.model})` : spec.platform],
      ['Game', spec.game],
      ['Emulator', spec.emulator],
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
        ['Last action', row.lastAction ? `${row.lastAction} · ${rel(row.lastActionAt)} (${formatTime(row.lastActionAt)})` : '—'],
      ];
      ui.inspectorConfig.replaceChildren(...facts.flatMap(([term, value]) => [
        node('dt', { text: term }),
        node('dd', { className: /Declared/.test(term) ? 'declared' : '', text: value }),
      ]));
    }
    // Logs belong to a container; after Remove containers the old tail is gone too.
    const hasLogs = Boolean(row.logs) && Boolean(row.container);
    ui.detailLog.hidden = !hasLogs;
    if (hasLogs && ui.detailLog.textContent !== row.logs) {
      ui.detailLog.textContent = row.logs;
      ui.detailLog.scrollTop = ui.detailLog.scrollHeight;
    }
    ui.logNote.textContent = row.logsError && row.container
      ? tr('worlds.logsUnavailable', `Logs unavailable: ${row.logsError.title}. ${row.logsError.next}`, { title: row.logsError.title, next: row.logsError.next })
      : !row.container ? tr('worlds.logsNoContainer', 'No container yet, so there are no logs. Press Start to run it.')
        : row.status === 'running' ? tr('worlds.logsFollowing', `Following logs every ${LOG_POLL_MS / 1000} s while running.`, { seconds: LOG_POLL_MS / 1000 })
          : hasLogs ? tr('worlds.logsLast', 'Showing the last loaded logs.') : tr('worlds.logsNone', 'No logs loaded. Press Refresh logs to read them.');
  }

  // "Last read from Kiri 2 minutes ago" from the real listing timestamp.
  function renderKiriRead() {
    if (!ui.kiriReadText) return;
    const kiri = state.kiri;
    ui.kiriRead.dataset.state = state.refreshing ? 'checking' : kiri.status;
    ui.kiriReadText.textContent = state.refreshing ? tr('worlds.reading', 'Reading Kiri…')
      : kiri.status === 'error' ? tr('worlds.readFailed', `Kiri read failed ${rel(kiri.at)}`, { time: rel(kiri.at) })
        : kiri.at ? tr('worlds.lastRead', `Last read from Kiri ${rel(kiri.at)}`, { time: rel(kiri.at) })
          : tr('worlds.notRead', 'Not read from Kiri yet');
    ui.kiriReadText.setAttribute('title', kiri.at ? formatTime(kiri.at) : '');
    ui.refreshStatus.setAttribute('aria-busy', state.refreshing ? 'true' : 'false');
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
    ui.refreshStatus.disabled = !runtimeReady() || state.refreshing;
    // Toolbar actions follow the real state: nothing to start, stop or remove
    // means the control is off.
    const rows = state.sandboxes.order.map((key) => state.sandboxes.rows[key]);
    ui.upAll.disabled = !open || busy || rows.every((row) => row.status === 'running');
    ui.stopAll.disabled = !open || busy || !rows.some((row) => row.status === 'running' || row.status === 'starting');
    ui.downAll.disabled = !open || busy || !rows.some((row) => row.container);
    renderKiriRead();
    renderConfirm();
    ui.retryAction.disabled = !state.actionError || (state.actionError.target ? model.isBusy(state.sandboxes, keysFor(state.actionError.target)) : false);
    const count = state.projects.length;
    const instanceCount = state.sandboxes.groups.filter((group) => !group.placeholder).length;
    ui.sandboxesSub.textContent = !open
      ? tr('worlds.openFirst', 'Open a project to see its sandboxes.')
      : count === 1 ? `${state.projects[0].config?.name ?? 'Project'} · ${state.projects[0].configPath}`
        : instanceCount === 1
          ? tr('worlds.projectsOneInstance', `${count} projects · 1 instance`, { count })
          : tr('worlds.projectsInstances', `${count} projects · ${plural(instanceCount, 'instance')}`, { count, instances: instanceCount });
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
    ui.projectName.textContent = count === 0 ? tr('top.noProject', tr('crumb.noProject', 'No project open'))
      : count === 1 ? (state.projects[0].config?.name ?? 'Project') : tr('top.projectsCount', `${count} projects`, { count });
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
      setState({ selected: target.dataset.focusKey.replace(/\|select$/, '') });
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
    ui.dismissProjectError.addEventListener('click', () => {
      setState({ projectError: null });
      ui.openFile.focus();
    });
    ui.refreshStatus.addEventListener('click', () => refresh());
    ui.upAll.addEventListener('click', () => runEverywhere('up'));
    ui.stopAll.addEventListener('click', () => everywhere('stop'));
    ui.downAll.addEventListener('click', () => everywhere('down'));
    ui.confirmOk?.addEventListener('click', () => settleConfirm(true));
    ui.confirmCancel?.addEventListener('click', () => settleConfirm(false));
    // Relative times ("2 minutes ago") stay honest while Worlds is open.
    root.setInterval(() => { if (state.view === 'sandboxes' && state.projects.length) render(); }, 30000);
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
        if (event.key !== 'Escape') return;
        if (state.confirm) { settleConfirm(false); return; }
        if (!state.menuOpen) return;
        const key = `${state.menuOpen}|menu`;
        setState({ menuOpen: null });
        [ui.studioRecentList, ui.rows, ui.detailActions].filter(Boolean)
          .flatMap((holder) => [...holder.querySelectorAll('[data-focus-key]')])
          .find((item) => item.dataset.focusKey === key)?.focus();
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
    startCreatedProject: (configPath) => runAction('up', { configPath, instance: '1', services: [] }),
    // Create writes a sandbox on disk in this session; add the returned
    // project to the opened list at once so Worlds builds its rows from it
    // instead of leaving the new sandbox under "Other sandboxes" until restart.
    openCreatedProject: async (project) => {
      if (!project || typeof project !== 'object') return null;
      const configPath = project.configPath || project.manifestPath;
      if (typeof configPath !== 'string' || !configPath) return null;
      const origin = project.origin || { kind: 'created', id: project.id || configPath };
      let opened = {
        ...project,
        configPath,
        projectId: project.projectId || project.id || '',
        origin,
      };
      if (!project.configPath || !project.projectId || !project.config) {
        try {
          await desktop.listSandboxes();
          const restored = await desktop.restoreProject(configPath);
          if (restored && typeof restored === 'object') opened = { ...opened, ...restored, configPath, origin };
        } catch { /* The legacy create result may have no Kiri record. */ }
      }
      await openProject(() => opened, opened.projectId || opened.id || 'file');
      await refresh({ quiet: true });
      return snapshot();
    },
    onRendererChange: null,
    isReady: () => runtimeReady(),
    // The shell reports the registry.catalog outcome; the chip shows it as is.
    setRegistryStatus: (registry) => setState({ registry: { status: String(registry?.status || 'unknown'), count: Number(registry?.count) || 0 } }),
    rerender: () => render(),
  });

  init();
}(typeof window !== 'undefined' ? window : null));
