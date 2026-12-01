// Kitty studio shell — one route source for every destination.
// Owns Discover, Library, Create (3 stages), Settings, Manifest editor and the
// voxel/motion bridge. The two live renderer views (Studio home, Worlds) keep
// their ids, capabilities and tests; this file only coordinates them.
(function initShell(root) {
  'use strict';
  if (!root || !root.document || !root.gameComposerDesktop) return;

  const doc = root.document;
  const api = root.gameComposerDesktop;
  const { t } = root.GCi18n || {};
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const studio = root.GCStudio || (root.GCStudio = {});
  const nav = root.GCNav.createNavigation('project');
  const motion = root.GCMotion;
  const voxelModule = root.GCVoxelScene;
  const flow = root.GCCreateFlow;
  const panel = doc.getElementById('view-shell');
  if (!panel || typeof t !== 'function') return;

  const DESTINATIONS = ['project', 'sandboxes', 'registry', 'consoles', 'games', 'controllers', 'settings', 'wizard'];
  // N64 example: gopher64 v1.2.4 (GPL-3.0) and Tortimer, an MIT-licensed
  // homebrew (github.com/celerizer/Tortimer). Kitty never points to or suggests
  // commercial ROMs; users can still pick any file of their own from disk.
  // Digests were computed from the downloaded bytes, not copied from a page.
  const URL_PRESETS = Object.freeze({
    n64: {
      emulatorUrl: 'https://github.com/gopher64/gopher64/releases/download/v1.2.4/gopher64-linux-aarch64',
      emulatorSha256: '738390197d834093246d1055b578399c7935a873b855edf5a4a442c57012144b',
      gameUrl: 'https://github.com/celerizer/Tortimer/releases/download/r1/Tortimer.z64',
      gameSha256: 'fee3ad2e7e3bed2e60f2722c5cb828e8831a800a8a09013dff548f17651ae241',
      title: 'Tortimer', consoleId: 'gopher64-n64', controllerId: 'n64-pad', platform: 'n64',
    },
  });
  studio.URL_PRESETS = URL_PRESETS;
  const state = {
    route: 'project',
    catalog: [],
    catalogLoaded: false,
    entry: null,
    library: null,
    wizard: null,
    settings: null,
    editor: null,
    error: null,
    notice: '',
    busy: false,
    prefs: { theme: 'system', locale: 'en', reducedMotion: false },
  };

  // ---------- DOM helpers ----------

  const el = (id) => doc.getElementById(id);
  function node(tag, props = {}, children = []) {
    const item = doc.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null || value === false) continue;
      if (key === 'value' && String(tag).toLowerCase() === 'textarea') { item.value = value; continue; }
      if (key === 'text') item.textContent = value;
      else if (key === 'className') item.className = value;
      else if (key === 'dataset') Object.assign(item.dataset, value);
      else if (key === 'onClick') item.addEventListener('click', value);
      else if (key === 'onChange') item.addEventListener('change', value);
      else if (key === 'onInput') item.addEventListener('input', value);
      else if (key === 'onSubmit') item.addEventListener('submit', value);
      else item.setAttribute(key, value === true ? '' : String(value));
    }
    for (const child of children) if (child) item.append(child);
    return item;
  }
  const button = (label, onClick, variant = '') => node('button', {
    type: 'button', className: `button ${variant}`.trim(), text: label, onClick,
  });
  function html(markup) {
    const holder = node('div');
    holder.innerHTML = markup; // pure view modules escape every value they render
    return holder;
  }
  function pageHead(title, lede, action) {
    return node('div', { className: 'page-head' }, [
      node('div', {}, [node('h1', { text: title, tabindex: '-1' }), node('p', { className: 'lede', text: lede })]),
      action || null,
    ]);
  }
  function errorPanel(error, retry) {
    if (!error) return null;
    return node('div', { className: 'error-panel', role: 'alert' }, [
      node('h2', { text: error.title || t('error.viewTitle') }),
      node('p', { text: error.next || t('error.viewNext') }),
      node('p', { className: 'error-detail', text: error.message || String(error) }),
      retry ? button(t('error.retry'), retry) : null,
    ]);
  }
  function noticeLine() {
    return node('p', { className: 'status-line', role: 'status', 'aria-live': 'polite', text: state.notice });
  }
  function setNotice(message) {
    state.notice = String(message || '');
    const line = panel.querySelector('.status-line');
    if (line) line.textContent = state.notice;
  }
  async function request(operation, payload = {}) {
    const result = await api.registryRequest(operation, payload);
    if (!result || !result.ok) {
      const error = new Error(result?.error?.message || 'Request failed');
      error.code = result?.error?.type || null;
      throw error;
    }
    return result.data;
  }
  function showError(error, retry) {
    state.error = { title: t('error.viewTitle'), next: t('error.viewNext'), message: error?.message || String(error) };
    render();
  }
  function describe(error) {
    return root.GCCore.describeError(error);
  }

  // ---------- Preferences: theme, locale, motion ----------

  function applyPreferences(settings) {
    const appearance = settings?.appearance || {};
    state.prefs = {
      theme: ['system', 'light', 'dark'].includes(appearance.theme) ? appearance.theme : 'system',
      locale: settings?.language === 'es' ? 'es' : 'en',
      reducedMotion: Boolean(appearance.reducedMotion),
      density: appearance.density === 'compact' ? 'compact' : 'comfortable',
      accent: ['lime', 'mint', 'blue', 'amber'].includes(appearance.accent) ? appearance.accent : 'lime',
    };
    doc.documentElement.dataset.theme = state.prefs.theme;
    doc.documentElement.dataset.accent = state.prefs.accent;
    doc.documentElement.dataset.reducedMotion = String(state.prefs.reducedMotion);
    doc.documentElement.dataset.density = state.prefs.density;
    doc.documentElement.lang = state.prefs.locale;
    root.GCi18n.setLocale(state.prefs.locale);
    applyStaticCopy();
    if (studio.rerender) studio.rerender();
    markRail(state.route);
    // CSS owns the token values (motion.css has both the media query and the
    // data-attribute selector); JS only publishes the resolved policy. Writing
    // inline styles would violate style-src 'self'.
    if (motion) {
      // CSSOM writes are allowed under style-src 'self' (only inline style
      // attributes are blocked), so the resolved tokens land on :root.
      const declarations = motion.cssVariables({ reducedMotion: state.prefs.reducedMotion }).split(';');
      for (const declaration of declarations) {
        const [name, value] = declaration.split(':').map((part) => part && part.trim());
        if (name && value && doc.documentElement.style) doc.documentElement.style.setProperty(name, value);
      }
      doc.documentElement.dataset.motionState = String(motion.transitionFor('state', { reducedMotion: state.prefs.reducedMotion }).durationMs);
      doc.documentElement.dataset.motionPanel = String(motion.transitionFor('panel', { reducedMotion: state.prefs.reducedMotion }).durationMs);
    }
    syncVoxelPrefs();
    syncIslandPrefs();
  }

  // Static copy in index.html carries data-i18n keys; English is the markup
  // default, so this only matters after a locale change.
  const TABLE_HEADS = ['worlds.colSandbox', 'worlds.colStatus', 'worlds.colResources', 'worlds.colPort', 'worlds.colHealth', 'worlds.colLast'];
  function applyStaticCopy() {
    doc.querySelectorAll('[data-i18n]').forEach((item) => { item.textContent = t(item.dataset.i18n); });
    const skip = doc.querySelector('.skip-link');
    if (skip) skip.textContent = t('skip.main');
    doc.querySelectorAll('.sandbox-table thead th[scope="col"]').forEach((item, index) => {
      if (TABLE_HEADS[index]) item.textContent = t(TABLE_HEADS[index]);
    });
    const rail = el('rail-nav');
    if (rail) rail.setAttribute('aria-label', t('rail.label'));
  }

  // ---------- Routing ----------

  const routes = root.GCShellRoutes;
  function routeKind(route) {
    return routes.parseRoute(route).kind;
  }
  function markRail(route) {
    const kind = routeKind(route);
    const activeFor = (button) => {
      if (button.id === 'nav-project') return kind === 'project';
      if (button.id === 'nav-sandboxes') return kind === 'sandboxes';
      if (button.dataset.route === 'registry') return kind === 'registry' || kind === 'registry/detail';
      if (button.dataset.route === 'consoles') return kind === 'consoles' || kind === 'games' || kind === 'controllers';
      return button.dataset.route === kind;
    };
    doc.querySelectorAll('.rail-button').forEach((item) => {
      if (activeFor(item)) item.setAttribute('aria-current', 'page');
      else item.removeAttribute('aria-current');
    });
    const label = {
      project: 'nav.studio', sandboxes: 'nav.worlds', registry: 'nav.discover', 'registry/detail': 'nav.discover',
      consoles: 'nav.consoles', games: 'nav.games', controllers: 'nav.controllers', wizard: 'nav.create', settings: 'nav.settings',
      sandbox: 'editor.title',
    }[kind] || 'nav.studio';
    const crumb = el('route-name');
    if (crumb) crumb.textContent = t(label);
  }
  function navigate(route, options = {}) {
    const target = String(route || 'project');
    if (target !== state.route) nav.go(target);
    state.route = target;
    state.epoch = (state.epoch || 0) + 1;
    state.error = null;
    if (!options.keepNotice) { state.notice = ''; setNotice(''); }
    syncRouteVisibility();
    markRail(target);
    setVoxelVisibility();
    setIslandVisibility();
    renderTour();
    render().catch(showError);
  }
  function syncRouteVisibility() {
    const kind = routeKind(state.route);
    const shellRoute = !['project', 'sandboxes'].includes(kind);
    panel.hidden = !shellRoute;
    if (studio.showView) {
      studio.showView(kind === 'project' || kind === 'sandboxes' ? kind : 'shell');
    } else {
      const project = el('view-project');
      const sandboxes = el('view-sandboxes');
      if (project) project.hidden = kind !== 'project';
      if (sandboxes) sandboxes.hidden = kind !== 'sandboxes';
    }
  }
  function back() {
    const previous = nav.back();
    navigate(previous || 'project');
  }

  // ---------- Render dispatch ----------

  async function render() {
    const kind = routeKind(state.route);
    if (kind === 'project' || kind === 'sandboxes') {
      renderShellNotice();
      return;
    }
    panel.hidden = false;
    if (kind === 'registry' || kind === 'registry/detail') return renderDiscover(kind);
    if (['consoles', 'games', 'controllers'].includes(kind)) return renderLibrary(kind);
    if (kind === 'wizard') return renderWizard();
    if (kind === 'settings') return renderSettings(routes.parseRoute(state.route).group);
    if (kind === 'sandbox') return renderEditor();
  }
  function renderShellNotice() {
    const line = el('sandbox-notice') || el('project-status');
    if (line && state.notice) line.textContent = state.notice;
  }
  // An older async render must never repaint a newer destination.
  const stale = (epoch) => epoch !== state.epoch;
  function baseFor(epoch, children) {
    if (stale(epoch)) return panel;
    return base(children);
  }
  function base(children) {
    panel.replaceChildren(...children.filter(Boolean));
    const heading = panel.querySelector('h1');
    if (heading && typeof heading.focus === 'function') heading.focus();
    return panel;
  }

  // ---------- Discover / Registry ----------

  // registry.catalog answers with the Python registry's own state: `online`
  // (fetched now) or `offline` (served from cache). The Studio chip shows
  // exactly that; a failed call shows as unavailable.
  async function loadCatalog() {
    if (state.catalogLoaded) return state.catalog;
    try {
      const data = await request('registry.catalog');
      state.catalog = Array.isArray(data?.entries) ? data.entries : (Array.isArray(data) ? data : []);
      state.catalogLoaded = true;
      state.registryInfo = { status: data?.state === 'offline' ? 'offline' : 'online', count: state.catalog.length };
      studio.setRegistryStatus?.({ status: data?.state === 'offline' ? 'offline' : 'online', count: state.catalog.length });
    } catch (error) {
      state.registryInfo = { status: 'error', count: 0, message: error?.message || String(error) };
      studio.setRegistryStatus?.({ status: 'error', count: 0 });
      throw error;
    }
    return state.catalog;
  }
  async function refreshRegistryStatus() {
    studio.setRegistryStatus?.({ status: 'checking', count: 0 });
    if (!state.catalogLoaded) state.registryInfo = { status: 'checking', count: 0 };
    try { await loadCatalog(); } catch { /* chip already shows the failure */ }
  }
  const art = root.GCPixelArt || null;
  const KIND_FOR_ROUTE = { consoles: 'console', games: 'game', controllers: 'controller' };
  const hardware = root.GCHardwareArt || null;
  // Library/Discover cover band, in order: a game's own stored cover (loaded
  // into state.covers by renderLibrary), the hardware catalog drawing for
  // consoles and controllers, then the generated pixel scene.
  const coverFor = (entry, routeKind) => {
    const kind = KIND_FOR_ROUTE[routeKind] || entry?.kind || 'template';
    if (kind === 'game' && state.covers?.[entry?.id]) return state.covers[entry.id];
    if (art && hardware && kind === 'console') return art.dataUri(hardware.consoleSvg(entry));
    if (art && hardware && kind === 'controller') return art.dataUri(hardware.controllerSvg(entry));
    return art ? art.dataUri(art.coverSvg(String(entry?.id || entry?.title || entry?.name || ''), kind)) : '';
  };
  // Stored covers arrive as data URIs from the Python API (library.cover),
  // which only reads files the library itself stored and hash-checked.
  async function loadGameCovers(games) {
    const wanted = (games || []).filter((game) => game?.coverPath && game?.id);
    const covers = { ...(state.covers || {}) };
    await Promise.all(wanted.map(async (game) => {
      try {
        const out = await request('library.cover', { id: game.id });
        if (out?.dataUri) covers[game.id] = out.dataUri; else delete covers[game.id];
      } catch { delete covers[game.id]; }
    }));
    for (const id of Object.keys(covers)) if (!wanted.some((game) => game.id === id)) delete covers[id];
    state.covers = covers;
  }

  async function renderDiscover(kind) {
    const epoch = state.epoch;
    if (!state.catalogLoaded) {
      base([pageHead(t('discover.title'), t('discover.loading')),
        node('div', { className: 'skeleton', 'aria-hidden': 'true' }, [node('i'), node('i'), node('i')])]);
    }
    try {
      await loadCatalog();
    } catch (error) { showError(error, () => { state.catalogLoaded = false; navigate('registry'); }); return; }
    if (kind === 'registry/detail') return renderRegistryDetail();
    const counts = state.catalog.reduce((acc, item) => { acc[item.kind] = (acc[item.kind] || 0) + 1; return acc; }, {});
    const kinds = ['template', 'console', 'game', 'controller'];
    const stats = node('div', { className: 'stat-strip' }, kinds.map((key) => node('div', {}, [
      node('b', { text: String(counts[key] || 0) }), node('small', { text: t(`kind.${key}`) }),
    ])));
    const chips = node('div', { className: 'filter-row', role: 'group', 'aria-label': t('registry.filters') });
    const search = node('input', { type: 'search', 'aria-label': t('discover.search'), placeholder: t('discover.search'), dataset: { navKey: 'search' } });
    const kindSelect = node('select', { 'aria-label': t('discover.kind') });
    for (const value of ['', ...kinds]) kindSelect.append(node('option', { value, text: value ? t(`kind.${value}`) : t('kind.all') }));
    const consoleSelect = node('select', { 'aria-label': t('discover.console'), dataset: { filter: 'console' } });
    consoleSelect.append(node('option', { value: '', text: t('kind.all') }));
    const platformName = root.GCInputDefaults?.platformName || ((id) => String(id).toUpperCase());
    for (const option of root.GCRegistryView.consoleOptions(state.catalog, (id) => platformName(id), t)) {
      consoleSelect.append(node('option', { value: option.value, text: option.text }));
    }
    const platformSelect = node('select', { 'aria-label': t('discover.platform'), dataset: { filter: 'platform' } });
    platformSelect.append(node('option', { value: '', text: t('discover.allPlatforms') }));
    const order = Object.keys(root.GCInputDefaults?.PLATFORM_NAMES || {});
    const rank = (id) => (order.indexOf(id) === -1 ? order.length : order.indexOf(id));
    for (const value of root.GCRegistryView.platforms(state.catalog).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))) {
      platformSelect.append(node('option', { value, text: platformName(value) }));
    }
    const grid = node('div', { className: 'catalog-grid' });
    const paint = () => {
      const entries = root.GCRegistryView.filter(state.catalog, { kind: kindSelect.value, consoleId: consoleSelect.value, platform: platformSelect.value, query: search.value });
      grid.innerHTML = root.GCRegistryView.cards(entries, t, coverFor);
      grid.querySelectorAll('[data-action="detail"]').forEach((item) => item.addEventListener('click', () => {
        const entry = state.catalog.find((candidate) => candidate.id === item.dataset.id);
        if (entry) navigate(`registry/detail/${encodeURIComponent(entry.id)}`);
      }));
      grid.querySelectorAll('button').forEach((item) => item.classList.add('button', 'small'));
    };
    search.addEventListener('input', paint);
    kindSelect.addEventListener('change', paint);
    consoleSelect.addEventListener('change', paint);
    chips.append(search, kindSelect, consoleSelect, platformSelect);
    platformSelect.addEventListener('change', paint);
    paint();
    baseFor(epoch, [
      pageHead(t('discover.title'), t('discover.lede'), button(t('nav.create'), () => navigate('wizard'), 'primary')),
      stats, chips, grid, noticeLine(),
      node('p', { className: 'local-note', text: t('discover.localOnly') }),
      errorPanel(state.error, () => { state.error = null; navigate('registry'); }),
    ]);
  }

  async function renderRegistryDetail() {
    const epoch = state.epoch;
    const id = decodeURIComponent(state.route.split('/')[2] || state.entry?.id || '');
    const entry = state.catalog.find((item) => item.id === id) || state.entry;
    if (!entry) { base([pageHead(t('discover.registry'), t('discover.lede')), node('p', { className: 'empty', text: t('discover.emptyFiltered') })]); return; }
    let previewText = '';
    try {
      const result = await request('registry.preview', { kind: entry.kind, id: entry.id });
      previewText = result?.manifestText || JSON.stringify(result?.entry || {}, null, 2);
    } catch (error) { state.error = describe(error); }
    const detail = html(root.GCRegistryView.detail(entry, t, coverFor));
    detail.querySelector('[data-action="add"]')?.addEventListener('click', async () => {
      try {
        await request('library.add', { kind: entry.kind, id: entry.id });
        setNotice(t('registry.added', { name: entry.name }));
      } catch (error) { state.error = describe(error); render(); }
    });
    detail.querySelector('[data-action="use"]')?.addEventListener('click', () => {
      startWizard({ type: entry.kind === 'template' ? 'template' : 'library', id: entry.id, catalogId: entry.id });
    });
    detail.querySelectorAll('button').forEach((item) => item.classList.add('button', 'small'));
    const terminal = node('pre', { className: 'terminal', text: previewText });
    baseFor(epoch, [
      pageHead(entry.name || t('discover.registry'), t('discover.previewTitle'), button(t('discover.back'), () => navigate('registry'))),
      node('div', { className: 'detail-grid' }, [detail, node('div', {}, [
        node('h2', { text: t('editor.readOnly') }), terminal,
      ])]),
      noticeLine(), errorPanel(state.error, () => { state.error = null; renderDiscover('registry/detail'); }),
    ]);
  }

  // ---------- Local library ----------

  // Add / edit / remove forms live in library-panel.js; this file keeps the tabs and grid.
  let libraryPanel = null;
  function panelFor() {
    libraryPanel ??= root.GCLibraryPanel.createLibraryPanel({
      node, button, t, request, desktop: api, base, pageHead, noticeLine, setNotice, describe, navigate, state, loadCatalog,
      view: root.GCLibraryView,
    });
    return libraryPanel;
  }

  async function renderLibrary(kind) {
    const epoch = state.epoch;
    try {
      state.library = await request('library.list');
    } catch (error) { showError(error, () => navigate(kind)); return; }
    if (kind === 'games') await loadGameCovers(state.library?.games);
    const tabs = node('nav', { className: 'library-tabs', 'aria-label': t('nav.library') });
    for (const route of ['consoles', 'games', 'controllers']) {
      const item = node('button', { type: 'button', dataset: { route }, text: t(`nav.${route}`), onClick: () => navigate(route) });
      if (route === kind) item.setAttribute('aria-current', 'page');
      tabs.append(item);
    }
    const list = node('div', { className: 'library-grid' });
    list.innerHTML = root.GCLibraryView.render(state.library, kind, t, coverFor);
    list.querySelectorAll('button').forEach((item) => item.classList.add('button', 'small'));
    list.querySelectorAll('[data-favorite]').forEach((item) => {
      item.classList.add('icon-button');
      const active = item.getAttribute('aria-pressed') === 'true';
      item.textContent = active ? '♥' : '♡';
      item.setAttribute('aria-label', active ? t('library.favoriteOn') : t('library.favoriteOff'));
      item.addEventListener('click', async () => {
        try {
          await request('library.favorite', { kind: 'game', id: item.dataset.favorite, favorite: !active });
          setNotice(t('settings.saved'));
          await renderLibrary(kind);
        } catch (error) { state.error = describe(error); render(); }
      });
    });
    const panelApi = panelFor();
    panelApi.bind(list, kind, () => renderLibrary(kind));
    const add = button(t(root.GCLibraryView.ADD_KEY[kind]), () => panelApi.openForm(kind), 'primary');
    add.dataset.action = 'add-item';

    baseFor(epoch, [
      pageHead(t('library.title'), t('library.lede'), add), tabs,
      list, noticeLine(), node('p', { className: 'local-note', text: t('library.localOnly') }),
      errorPanel(state.error, () => { state.error = null; navigate(kind); }),
    ]);
  }

  // ---------- Create flow: Select / Configure / Review & Launch ----------

  function startWizard(source = { type: 'template' }) {
    state.wizard = {
      stage: 0, source, name: '', description: '', document: null, manifestText: '',
      errors: [], validation: null, romPath: '', title: '', consoleId: '', controllerId: '', coverPath: '',
      emulatorUrl: '', gameUrl: '', emulatorSha256: '', gameSha256: '', emulatorMeta: null, gameMeta: null,
      fieldPath: '', fieldValue: '', checked: false,
    };
    navigate('wizard');
  }
  function wizardStages() {
    const holder = node('ol', { className: 'stepper', 'aria-label': t('wizard.stepper') });
    const keys = routes.STAGES.map((stage) => `create.${stage}`);
    keys.forEach((key, index) => {
      const item = node('li', { 'aria-current': index === state.wizard.stage ? 'step' : 'false', dataset: { complete: index < state.wizard.stage ? 'true' : 'false' } }, [
        node('span', { className: 'step-number', text: `0${index + 1}` }), node('span', { text: t(key) }),
      ]);
      holder.append(item);
    });
    return holder;
  }
  async function renderWizard() {
    const epoch = state.epoch;
    if (!state.wizard) { startWizard(); return; }
    const w = state.wizard;
    const body = node('div', { className: `create-grid create-grid-stage-${w.stage}` });
    let aside = null;
    if (w.stage === 0) {
      body.append(await selectStage());
      aside = node('aside', { className: 'create-aside' }, [
        node('div', { className: 'panel panel-pad' }, [node('h2', { text: t('editor.readOnly') }), node('p', { className: 'lede', text: t('create.launchNote') })]),
        node('pre', { className: 'terminal', text: w.manifestText || t('create.noSource') }),
      ]);
      if (!w.manifestText && w.source.type === 'template' && w.source.id) {
        aside.lastChild.textContent = t('create.templatePicked', { id: w.source.id });
      }
      body.append(aside); aside = null;
    } else if (w.stage === 1) {
      const split = await configureStage();
      body.replaceChildren(...split);
    } else {
      body.append(reviewStage());
      body.append(node('aside', { className: 'create-aside review-manifest' }, [
        node('div', { className: 'panel panel-pad' }, [node('h2', { text: t('editor.readOnly') }), node('p', { className: 'lede', text: t('create.launchNote') })]),
        node('pre', { className: 'terminal', text: w.manifestText }),
      ]));
    }
    const actions = node('div', { className: 'create-actions' }, [
      button(t('action.cancel'), () => { state.wizard = null; navigate('project'); }),
      button(t('action.back'), () => {
        if (w.stage > 0) { w.stage -= 1; renderWizard(); }
        else { state.wizard = null; navigate('project'); }
      }),
      button(w.stage === 2 ? t('action.create') : t('action.next'), () => advanceWizard(), 'primary'),
    ]);
    if (w.stage === 0) { actions.children[1].disabled = true; actions.children[1].dataset.alwaysDisabled = 'true'; }
    const primary = actions.querySelector('.button.primary');
    const nameInput = body.querySelector('[data-wizard-name]');
    const canContinue = () => {
      const hasName = Boolean(String(w.name || '').trim());
      const hasSource = w.source.type === 'template' ? Boolean(w.source.id && w.manifestText)
        : w.source.type === 'library' ? Boolean(w.source.id && w.consoleId)
          : w.source.type === 'local' ? Boolean(w.romPath && w.consoleId)
            : w.source.type === 'url' ? Boolean(w.emulatorUrl && w.gameUrl && w.emulatorMeta && w.gameMeta && w.consoleId)
              : w.source.type === 'templateFile' ? Boolean(w.manifestText && w.templateSource) : false;
      primary.disabled = w.stage === 0 ? !(hasName && hasSource) : w.stage === 2 ? !w.validation?.ok : false;
    };
    if (w.stage === 0 && nameInput) nameInput.addEventListener('input', canContinue);
    canContinue();
    baseFor(epoch, [
      pageHead(t('create.title'), t('create.lede')),
      node('div', { className: 'create-progress' }, [wizardStages(), node('p', { className: 'create-progress-note', text: w.stage === 0 ? t('create.selectTitle') : w.stage === 1 ? t('create.configureTitle') : t('create.reviewTitle') })]),
      body,
      noticeLine(), errorPanel(state.error, () => { state.error = null; renderWizard(); }), actions,
    ]);
  }

  async function selectStage() {
    const w = state.wizard;
    if (!state.catalogLoaded) { try { await loadCatalog(); } catch (error) { state.error = describe(error); } }
    // A template picked in Discover shows its pinned manifest here. registry.preview
    // is the same read-only call Discover detail uses; nothing is written or started.
    if (w.source.type === 'template' && w.source.id && !w.manifestText) {
      try {
        const preview = await request('registry.preview', { kind: 'template', id: w.source.id });
        if (state.wizard === w && w.source.type === 'template' && w.source.id) {
          w.manifestText = preview.manifestText || '';
          if (w.manifestText) w.document = (await request('manifest.parse', { text: w.manifestText })).document;
        }
      } catch (error) { state.error = describe(error); }
    }
    const sources = node('div', { className: 'source-grid' });
    const options = [
      ['template', t('create.sourceTemplate'), t('create.fromTemplate')],
      ['library', t('create.sourceLibrary'), t('create.fromLibrary')],
      ['local', t('create.sourceLocal'), t('create.fromLocal')],
      ['url', t('create.sourceUrl'), t('create.fromUrl')],
      ['templateFile', t('create.sourceTemplateFile'), t('create.fromTemplateFile')],
    ];
    for (const [type, title, detail] of options) {
      sources.append(node('button', {
        type: 'button', className: 'source-option', dataset: { source: type }, 'aria-pressed': String(flow.sourcePressed(w.source, type)),
        onClick: () => {
          if (w.source.type !== type) {
            w.manifestText = ''; w.document = null; w.validation = null; w.errors = [];
            w.romPath = ''; w.title = ''; w.consoleId = ''; w.controllerId = ''; w.templateSource = null;
            w.source = { type };
          }
          if (type === 'url' && !w.emulatorUrl && !w.gameUrl) Object.assign(w, URL_PRESETS.n64);
          renderWizard();
        },
      }, [node('strong', { text: title }), node('span', { text: detail })]));
    }
    const form = node('div', { className: 'create-form create-select-form' }, [node('div', { className: 'create-form-heading' }, [node('h2', { text: t('create.selectTitle') })]), sources]);
    if (w.source.type === 'template' && w.source.id) {
      form.append(node('p', { className: 'chosen-source', role: 'status', text: t('create.chosenTemplate', { name: flow.entryName(w.source.id, state.catalog) }) }));
    }
    if (w.source.type === 'template') {
      const templates = state.catalog.filter((entry) => entry.kind === 'template');
      const chooser = node('div', { className: 'template-choice-grid', role: 'group', 'aria-label': t('create.sourceTemplate') });
      for (const item of templates) {
        const cover = coverFor(item, 'template');
        chooser.append(node('button', {
          type: 'button', className: 'wizard-template-option', 'aria-pressed': String(w.source.id === item.id),
          onClick: () => {
            if (w.source.id === item.id) return;
            w.source = { type: 'template', id: item.id };
            w.manifestText = ''; w.document = null; w.validation = null; w.errors = [];
            renderWizard();
          },
        }, [node('span', { className: 'wizard-template-cover' }, cover ? [node('img', { src: cover, alt: '' })] : []),
          node('span', { className: 'wizard-template-copy' }, [node('strong', { text: item.name || item.id }), node('small', { text: item.description || item.publisher || item.id })])]));
      }
      if (!templates.length) chooser.append(node('p', { className: 'empty', text: t('create.noSource') }));
      form.append(chooser);
    }
    if (w.source.type === 'local') {
      const choose = async (path) => {
        if (!path) return;
        w.romPath = path;
        const found = await request('library.detectLocalGame', { path });
        w.title = found.title || '';
        w.consoleOptions = found.consoles || [];
        w.controllerOptions = found.controllers || [];
        w.consoleId = w.consoleOptions[0]?.id || '';
        w.controllerId = await preferredController(w.controllerOptions, found.platform || '');
        await composeDraft();
        renderWizard();
      };
      const drop = node('div', { className: 'rom-drop', role: 'button', tabindex: '0', 'aria-label': t('create.dropRom'), text: w.romPath || t('create.dropRom') });
      drop.addEventListener('click', () => api.pickRom().then(choose).catch((error) => showError(error)));
      drop.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); drop.click(); } });
      drop.addEventListener('dragover', (event) => { event.preventDefault(); drop.classList.add('is-dragging'); });
      drop.addEventListener('dragleave', () => drop.classList.remove('is-dragging'));
      drop.addEventListener('drop', (event) => {
        event.preventDefault(); drop.classList.remove('is-dragging');
        const file = event.dataTransfer?.files?.[0];
        if (file?.path) choose(file.path).catch((error) => showError(error));
      });
      form.append(drop);
      const title = node('input', { type: 'text', 'aria-label': t('library.gameTitle'), value: w.title, placeholder: t('library.gameTitle') });
      title.addEventListener('input', () => { w.title = title.value; });
      form.append(node('label', { className: 'field' }, [node('span', { text: t('library.gameTitle') }), title]));
      form.append(picker('library.console', w.consoleOptions || [], w.consoleId, (value) => { w.consoleId = value; composeDraft().then(() => renderWizard()); }));
      form.append(picker('create.pickController', w.controllerOptions || [], w.controllerId, (value) => { w.controllerId = value; composeDraft().then(() => renderWizard()); }));
    } else if (w.source.type === 'url') {
      form.append(button(t('create.useN64Example'), () => { Object.assign(w, URL_PRESETS.n64); renderWizard(); }));
      const urlField = (labelKey, key, metaKey, digestKey) => {
        const input = node('input', { type: 'text', 'aria-label': t(labelKey), value: w[key] || '', placeholder: t(labelKey) });
        input.addEventListener('input', () => {
          w[key] = input.value;
          if (metaKey) { w[metaKey] = null; w[digestKey] = ''; }
        });
        input.addEventListener('change', () => { composeDraft().then(() => renderWizard()); });
        form.append(node('label', { className: 'field' }, [node('span', { text: t(labelKey) }), input]));
      };
      urlField('create.emulatorUrl', 'emulatorUrl', 'emulatorMeta', 'emulatorSha256');
      urlField('create.gameUrl', 'gameUrl', 'gameMeta', 'gameSha256');
      const digestField = (labelKey, key) => {
        const input = node('input', { type: 'text', 'aria-label': t(labelKey), value: w[key] || '', placeholder: t(labelKey) });
        input.addEventListener('input', () => { w[key] = input.value; });
        input.addEventListener('change', () => { composeDraft().then(() => renderWizard()); });
        form.append(node('label', { className: 'field' }, [node('span', { text: t(labelKey) }), input]));
      };
      digestField('create.emulatorSha256', 'emulatorSha256');
      digestField('create.gameSha256', 'gameSha256');
      const urlControllers = (state.catalog || []).filter((entry) => entry.kind === 'controller');
      form.append(picker('create.pickConsole', (state.catalog || []).filter((entry) => entry.kind === 'console'), w.consoleId,
        async (value) => {
          w.consoleId = value;
          const platform = (state.catalog || []).find((entry) => entry.kind === 'console' && entry.id === value)?.platform || '';
          if (!w.controllerId && platform) {
            const fits = urlControllers.filter((entry) => Object.prototype.hasOwnProperty.call(entry.defaultMapping || {}, platform));
            w.controllerId = await preferredController(fits, platform);
          }
          composeDraft().then(() => renderWizard());
        }));
      form.append(picker('create.pickController', urlControllers, w.controllerId,
        (value) => { w.controllerId = value; composeDraft().then(() => renderWizard()); }));
    } else if (w.source.type === 'templateFile') {
      form.append(templateSourcePicker(w));
    } else if (w.source.type === 'library') {
      try {
        state.library = await request('library.list');
        await controllerDefaults();
        form.append(librarySetPickers(w));
      } catch (error) { state.error = describe(error); }
    }
    const name = node('input', { type: 'text', 'aria-label': t('create.name'), value: w.name, required: true, placeholder: t('create.name'), dataset: { field: 'sandbox-name', wizardName: 'true' } });
    name.addEventListener('input', () => { w.name = name.value; w.checked = false; name.removeAttribute('aria-invalid'); });
    const description = node('textarea', { 'aria-label': t('create.description'), value: w.description, rows: '3', placeholder: t('create.description') });
    description.addEventListener('input', () => { w.description = description.value; });
    form.append(node('label', { className: 'field' }, [node('span', { text: t('create.name') }), name, node('small', { text: t('create.uniqueName') })]),
      node('label', { className: 'field' }, [node('span', { text: t('create.description') }), description]));
    if (!w.romPath && !w.manifestText && !w.source.id) form.append(node('p', { className: 'empty', text: t('create.noSource') }));
    return form;
  }
  // Library set: one saved game + console + controller. Saved items come first; registry
  // consoles/controllers stay available. Picking a game preselects its console and a
  // compatible controller; every change recomposes the read-only manifest preview in Python.
  function librarySetPickers(w) {
    const view = root.GCLibraryView;
    const choices = view.createChoices(state.library, state.catalog);
    const registryGame = state.catalog.find((entry) => entry.kind === 'game' && entry.id === w.source.id);
    if (registryGame && !choices.games.some((game) => game.id === registryGame.id)) {
      choices.games.push({ id: registryGame.id, name: registryGame.name, platform: registryGame.platform || '', consoleId: (registryGame.consoles || [])[0] || '' });
    }
    const defaults = state.settings?.controllers?.defaults || {};
    const rows = root.GCInputDefaults ? root.GCInputDefaults.groupPlatforms(state.catalog, state.library) : [];
    if (w.source.id && !w.consoleId && !w.controllerId) Object.assign(w, view.defaultsForGame(w.source.id, choices, w, defaults, rows));
    const recompose = () => composeDraft().then(() => renderWizard());
    const holder = node('div', { className: 'library-set', dataset: { source: 'library' } });
    holder.append(node('p', { className: 'field' }, [node('span', { text: t('create.fromLibrary') })]));
    holder.append(picker('create.pickGame', choices.games, w.source.id || '', (value) => {
      w.source = { type: 'library', id: value, gameId: value };
      Object.assign(w, view.defaultsForGame(value, choices, {}, defaults, rows));
      recompose();
    }));
    holder.append(picker('create.pickConsole', choices.consoles, w.consoleId, (value) => { w.consoleId = value; recompose(); }));
    holder.append(picker('create.pickController', choices.controllers, w.controllerId, (value) => { w.controllerId = value; recompose(); }));
    const missing = [['games', 'library.addGame'], ['consoles', 'library.addConsole'], ['controllers', 'library.addController']]
      .filter(([route]) => !(state.library?.[route] || []).length);
    if (missing.length) {
      holder.append(node('p', { className: 'empty', text: t('create.librarySetHint') }));
      holder.append(node('div', { className: 'toolbar' }, missing.map(([route, key]) => button(t(key), () => navigate(route)))));
    }
    return holder;
  }
  // Template from a pinned URL or a local folder: Python fetches/reads it, checks
  // the pin, and returns the manifest with its `template` provenance block.
  function templateSourcePicker(w) {
    const fields = root.GCSourceField;
    const saved = w.templateSource || { mode: 'url', url: '', sha256: '', path: '' };
    const input = fields.createSourceInput({ node, button, t, desktop: api }, {
      kind: 'template', mode: saved.mode, folder: 'only',
      onChange: (values) => { w.templateSource = values; },
      onError: (error) => showError(error),
    });
    Object.entries({ url: saved.url, sha256: saved.sha256, path: saved.path }).forEach(([key, value]) => { input.inputs[key].value = value || ''; });
    const load = button(t('create.templateLoad'), async () => {
      w.templateSource = input.values();
      const problems = fields.validateSource(w.templateSource, t);
      if (problems.length) { setNotice(problems.join(' ')); return; }
      await composeDraft();
      renderWizard();
    }, 'primary');
    load.dataset.action = 'load-template-source';
    return node('div', { className: 'library-form', dataset: { source: 'templateFile' } }, [input.element, load]);
  }
  function templateSourcePayload(w) {
    const values = w.templateSource || {};
    return values.mode === 'url' ? { url: String(values.url || '').trim(), sha256: String(values.sha256 || '').trim().toLowerCase() }
      : { path: String(values.path || '').trim() };
  }
  function picker(label, options, selected, onChange) {
    const select = node('select', { 'aria-label': t(label) });
    select.append(node('option', { value: '', text: t('field.choose') }));
    for (const item of options) select.append(node('option', { value: item.id, text: item.name || item.id }));
    select.value = selected || '';
    select.addEventListener('change', () => onChange(select.value));
    return node('label', { className: 'field' }, [node('span', { text: t(label) }), select]);
  }
  async function composeUrlDraft(w) {
    if (!w.emulatorUrl || !w.gameUrl) return;
    for (const [urlKey, metaKey, digestKey, maxBytes] of [
      ['emulatorUrl', 'emulatorMeta', 'emulatorSha256', 128 * 1024 ** 2],
      ['gameUrl', 'gameMeta', 'gameSha256', 2 * 1024 ** 3],
    ]) {
      const meta = w[metaKey];
      if (meta && meta.url === w[urlKey] && w[digestKey] === meta.sha256) continue;
      const found = await request('library.inspectUrl', { url: w[urlKey], maxBytes });
      w[metaKey] = found;
      w[digestKey] = found.sha256;
    }
    const composed = await request('sandbox.composeFromUrls', {
      name: w.name || 'new-sandbox', title: w.title || undefined,
      emulatorUrl: w.emulatorUrl, gameUrl: w.gameUrl,
      emulatorSha256: w.emulatorSha256, gameSha256: w.gameSha256,
      consoleId: w.consoleId || undefined, controllerId: w.controllerId || undefined,
    });
    w.manifestText = composed.manifestText;
  }
  async function composeDraft() {
    const w = state.wizard;
    try {
      if (w.source.type === 'url') {
        await composeUrlDraft(w);
      } else if (w.source.type === 'templateFile') {
        if (!w.templateSource) return;
        const planned = await request('sandbox.planTemplateSource', { source: templateSourcePayload(w) });
        if (planned.missingFiles?.length) {
          throw new Error(planned.missingFiles.map((item) => `${item.field}: ${item.path}`).join('; '));
        }
        w.manifestText = planned.manifestText;
      } else if (w.source.type === 'local') {
        if (!w.romPath) return;
        const composed = await request('sandbox.compose', {
          name: w.name || 'new-sandbox', localPath: w.romPath, title: w.title,
          consoleId: w.consoleId, controllerId: w.controllerId || undefined,
        });
        w.manifestText = composed.manifestText;
      } else if (w.source.type === 'library') {
        if (!w.source.id) return;
        const composed = await request('sandbox.compose', {
          name: w.name || 'new-sandbox', gameId: w.source.id, consoleId: w.consoleId || undefined,
          controllerId: w.controllerId || undefined,
        });
        w.manifestText = composed.manifestText;
      }
      const parsed = await request('manifest.parse', { text: w.manifestText });
      w.document = parsed.document;
      state.error = null;
    } catch (error) {
      // A failed compose (e.g. a SNES game on a NES console) must not leave the previous preview standing.
      w.manifestText = ''; w.document = null;
      state.error = describe(error);
    }
  }
  async function advanceWizard() {
    const w = state.wizard;
    if (!w || w.busy) return;
    w.busy = true;
    setWizardBusy(true);
    let repaint = true; // validation notices keep the page (and the focused field) as is
    try {
      if (w.stage === 0) {
        if (!w.name?.trim()) { repaint = false; setNotice(t('create.nameRequired')); focusWizardName(); return; }
        const check = await request('sandbox.checkName', { name: w.name.trim() });
        if (check && check.ok === false) { repaint = false; setNotice(check.error || check.message || t('create.uniqueName')); focusWizardName(); return; }
        w.checked = true;
        if (w.source.type === 'template') {
          if (!w.source.id) { repaint = false; setNotice(t('create.noSource')); return; }
          const preview = await request('registry.preview', { kind: 'template', id: w.source.id });
          const parsed = await request('manifest.parse', { text: preview.manifestText });
          // Create writes the sandbox's slug as the manifest name; show that here too.
          w.document = flow.withSandboxName(parsed.document, check?.slug || '');
          w.manifestText = w.document === parsed.document ? preview.manifestText
            : (await request('manifest.dump', { document: w.document })).manifestText;
        } else await composeDraft(); // recompose so the preview carries the name typed after picking
        if (!w.manifestText) { setNotice(t('create.noSource')); return; }
        w.stage = 1;
        setNotice('');
      } else if (w.stage === 1) {
        const checked = await request('manifest.validate', { text: w.manifestText });
        w.validation = checked;
        w.errors = checked.errors || [];
        if (!checked.ok) return;
        w.stage = 2;
        setNotice('');
      } else {
        await createSandbox();
        return;
      }
    } catch (error) { state.error = describe(error); repaint = true; } finally {
      w.busy = false;
      if (state.wizard !== w) { /* Create finished and left the wizard */ } else if (repaint) await renderWizard();
      else setWizardBusy(false);
    }
  }
  function setWizardBusy(busy) {
    panel.querySelectorAll('.create-actions button').forEach((item) => { item.disabled = busy || item.dataset.alwaysDisabled === 'true'; });
    const actions = panel.querySelector('.create-actions');
    if (actions) actions.setAttribute('aria-busy', busy ? 'true' : 'false');
  }
  function focusWizardName() {
    const input = panel.querySelector('input[data-field="sandbox-name"]');
    if (!input) return;
    input.setAttribute('aria-invalid', 'true');
    input.focus();
  }
  // A successful create writes and starts the sandbox, but the renderer keeps
  // its own opened-project list: refreshing Kiri alone leaves the new sandbox
  // under "Other sandboxes". Open the project the create API returned so its
  // Worlds rows appear in this session, without an app restart.
  async function openCreatedSandbox(created, wizard) {
    if (!created || typeof studio.openCreatedProject !== 'function') return;
    const configPath = created.manifestPath || created.configPath;
    if (typeof configPath !== 'string' || !configPath) return;
    let config = wizard.document;
    if (!config && wizard.manifestText) {
      try { config = (await request('manifest.parse', { text: wizard.manifestText })).document; } catch { /* Kiri records still supply the rows */ }
    }
    await studio.openCreatedProject({
      ...created,
      configPath,
      projectId: created.projectId || created.id,
      config: config || {},
      origin: { kind: 'created', id: created.id || configPath },
    });
  }
  async function createSandbox() {
    const w = state.wizard;
    const payload = {
      name: w.name, description: w.description, manifestText: w.manifestText, start: true,
    };
    let operation = 'sandbox.create';
    if (w.source.type === 'template') payload.templateId = w.source.id;
    else if (w.source.type === 'templateFile') {
      operation = 'sandbox.createFromTemplateSource';
      payload.source = templateSourcePayload(w);
    } else if (w.source.type === 'local') {
      operation = 'sandbox.createLocal';
      Object.assign(payload, { romPath: w.romPath, title: w.title, consoleId: w.consoleId, controllerId: w.controllerId || undefined, coverPath: w.coverPath || undefined });
    } else if (w.source.type === 'url') {
      operation = 'sandbox.createFromUrls';
      Object.assign(payload, {
        emulatorUrl: w.emulatorUrl, gameUrl: w.gameUrl,
        emulatorSha256: w.emulatorSha256 || undefined, gameSha256: w.gameSha256 || undefined,
        emulatorSize: w.emulatorMeta?.size, gameSize: w.gameMeta?.size,
        title: w.title || undefined, platform: 'n64',
        consoleId: w.consoleId || undefined, controllerId: w.controllerId || undefined,
      });
    } else {
      Object.assign(payload, { gameId: w.source.id, consoleId: w.consoleId, controllerId: w.controllerId || undefined });
    }
    const created = await request(operation, payload);
    try { await openCreatedSandbox(created, w); } catch { /* the sandbox exists; a UI-open failure must not hide success */ }
    state.wizard = null;
    setNotice(t('create.created'));
    navigate('sandboxes', { keepNotice: true });
    if (studio.refresh) await studio.refresh();
  }

  // ---------- Manifest split editor (shared with Configure) ----------

  function validationPanel(validation, errors) {
    if (!validation && !(errors || []).length) return node('div', { className: 'validation-panel', text: t('create.validationEmpty') });
    const ok = validation ? validation.ok : !errors.length;
    const list = errors || validation?.errors || [];
    return node('div', { className: 'validation-panel', dataset: { state: ok ? 'success' : 'error' } }, [
      node('p', { text: ok ? t('status.valid') : t('status.invalid') }),
      list.length ? node('ul', {}, list.map((error) => node('li', { text: `${error.path || 'document'}: ${error.message || error}` }))) : null,
    ]);
  }
  async function configureStage() {
    const w = state.wizard;
    if (!w.document && w.manifestText) {
      try { w.document = (await request('manifest.parse', { text: w.manifestText })).document; } catch (error) { state.error = describe(error); }
    }
    const schema = state.schema || await api.getManifestSchema().catch(() => null);
    state.schema = schema;
    const fields = schema ? root.GCSchemaForm.walkSchema(schema) : [];
    const formWrap = node('div', { className: 'schema-fields' });
    if (schema) {
      formWrap.innerHTML = root.GCSchemaForm.render(fields, w.document || {}, t);
      formWrap.addEventListener('change', async (event) => {
        const field = fields.find((item) => item.path === event.target.name);
        if (!field) return;
        w.document = root.GCSchemaForm.setAt(w.document || {}, field.path, root.GCSchemaForm.parseInput(event.target.value, field.type));
        try {
          const dumped = await request('manifest.dump', { document: w.document });
          w.manifestText = dumped.manifestText;
          const checked = await request('manifest.validate', { text: w.manifestText });
          w.validation = checked; w.errors = checked.errors || [];
          area.value = w.manifestText;
          updateValidation();
        } catch (error) { state.error = describe(error); }
      });
    }
    const addPath = node('input', { type: 'text', 'aria-label': t('create.fieldPath'), placeholder: t('create.fieldPath') });
    const addValue = node('input', { type: 'text', 'aria-label': t('create.fieldValue'), placeholder: t('create.fieldValue') });
    const add = node('form', { className: 'new-schema-field' }, [addPath, addValue, node('button', { type: 'submit', className: 'button small', text: t('create.addField') })]);
    add.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!addPath.value) return;
      let value;
      try { value = JSON.parse(addValue.value || '""'); } catch { value = addValue.value; }
      w.document = root.GCSchemaForm.setAt(w.document || {}, addPath.value, value);
      const dumped = await request('manifest.dump', { document: w.document });
      w.manifestText = dumped.manifestText; area.value = w.manifestText;
      await validate();
    });
    formWrap.append(add);
    const area = node('textarea', { className: 'terminal', rows: '18', spellcheck: 'false', 'aria-label': 'gamecomposer.yml', value: w.manifestText });
    const validationHost = node('div');
    const updateValidation = () => { validationHost.replaceChildren(validationPanel(w.validation, w.errors)); };
    const validate = async () => {
      try {
        const checked = await request('manifest.validate', { text: area.value });
        w.validation = checked; w.errors = checked.errors || [];
        if (checked.ok) {
          const parsed = await request('manifest.parse', { text: area.value });
          w.document = parsed.document;
        }
      } catch (error) { state.error = describe(error); }
      updateValidation();
    };
    let timer = null;
    area.addEventListener('input', () => {
      w.manifestText = area.value;
      if (timer) root.clearTimeout(timer);
      timer = root.setTimeout(() => { validate(); }, 250);
    });
    area.addEventListener('change', validate);
    updateValidation();
    return [
      node('div', { className: 'create-form' }, [node('h2', { text: t('create.configureTitle') }), formWrap]),
      node('div', { className: 'editor' }, [node('h2', { text: t('editor.title') }), area, validationHost, button(t('action.refresh'), validate)]),
    ];
  }

  function reviewStage() {
    const w = state.wizard;
    const facts = [
      [t('create.name'), w.name], [t('create.description'), w.description || '—'],
      [t('create.source'), w.source.type === 'local' ? w.romPath
        : w.source.type === 'url' ? `${w.emulatorUrl} + ${w.gameUrl}`
          : w.source.type === 'templateFile' ? (templateSourcePayload(w).url || templateSourcePayload(w).path)
            : flow.entryName(w.source.id, state.catalog, state.library)],
      ...(['template', 'templateFile'].includes(w.source.type) ? [] : [[t('create.pickConsole'), flow.entryName(w.consoleId, state.catalog, state.library) || '—'],
        [t('create.pickController'), flow.entryName(w.controllerId, state.catalog, state.library) || '—']]),
      [t('create.declared'), w.document ? t('create.services', { count: Object.keys(w.document.services || {}).length }) : '—'],
      [t('create.validation'), w.validation ? (w.validation.ok ? t('status.valid') : t('status.invalid')) : '—'],
    ];
    return node('section', { className: 'create-form review-card' }, [
      node('div', { className: 'create-form-heading' }, [node('h2', { text: t('create.reviewTitle') })]),
      node('dl', { className: 'review-list' }, facts.flatMap(([key, value]) => [node('dt', { text: key }), node('dd', { text: String(value ?? '—') })])),
      node('div', { className: 'review-confirmation' }, [node('span', { className: 'icon icon-check', 'aria-hidden': 'true' }), node('div', {}, [node('strong', { text: t('status.valid') }), node('p', { text: t('create.launchNote') })])]),
    ]);
  }

  // ---------- Manifest editor route ----------

  async function renderEditor() {
    const epoch = state.epoch;
    const parsed = routes.parseRoute(state.route);
    const configPath = parsed.id;
    const projects = studio.snapshot?.().projects || [];
    const project = projects.find((item) => item.configPath === configPath);
    if (!project) {
      baseFor(epoch, [pageHead(t('editor.title'), t('editor.noProject')), button(t('nav.create'), () => navigate('wizard'), 'primary')]);
      return;
    }
    if (!state.editor || state.editor.id !== configPath) {
      try {
        // The Python store ids are its own project folder names, not the Kiri
        // label carried by a row. Resolve through the real sandbox listing.
        const listed = await request('sandbox.list');
        const match = (Array.isArray(listed) ? listed : []).find((item) => item.manifestPath === configPath)
          || (Array.isArray(listed) ? listed : []).find((item) => configPath.startsWith(`${item.path}/`));
        const id = match?.id || project.projectId;
        const result = await request('sandbox.readManifest', { id });
        state.editor = { id: configPath, projectId: id, text: result?.manifestText || result?.text || '', document: null, errors: [], validation: null };
      } catch (error) {
        baseFor(epoch, [pageHead(t('editor.title'), t('editor.noProject')),
          errorPanel(describe(error), () => { state.editor = null; navigate(state.route); })]);
        return;
      }
    }
    const editor = state.editor;
    const area = node('textarea', { className: 'terminal', rows: '18', spellcheck: 'false', 'aria-label': 'gamecomposer.yml', value: editor.text });
    const validationHost = node('div');
    const update = () => validationHost.replaceChildren(validationPanel(editor.validation, editor.errors));
    let timer = null;
    const validate = async () => {
      try {
        editor.validation = await request('manifest.validate', { text: area.value });
        editor.errors = editor.validation.errors || [];
      } catch (error) { state.error = describe(error); }
      update();
    };
    area.addEventListener('input', () => {
      editor.text = area.value;
      if (timer) root.clearTimeout(timer);
      timer = root.setTimeout(validate, 250);
    });
    area.addEventListener('change', validate);
    update();
    const form = node('div', { className: 'create-form' }, [node('h2', { text: t('editor.title') }), area, validationHost]);
    const actions = node('div', { className: 'form-actions' }, [
      button(t('action.cancel'), () => navigate('sandboxes')),
      button(t('editor.import'), async () => {
        try {
          const path = await api.pickManifest();
          if (!path) return;
          const imported = await request('manifest.import', { path });
          editor.text = imported.manifestText; area.value = editor.text;
          if (imported.missingFiles?.length) setNotice(t('editor.needFile'));
          await validate();
        } catch (error) { state.error = describe(error); render(); }
      }),
      button(t('editor.export'), async () => {
        try { await request('sandbox.export', { id: editor.projectId, path: `${editor.id}.export.yml` }); setNotice(t('settings.saved')); }
        catch (error) { state.error = describe(error); render(); }
      }),
      button(t('editor.duplicate'), async () => {
        try { await request('sandbox.duplicate', { id: editor.projectId, name: `${project.name}-copy`, description: '' }); setNotice(t('settings.saved')); }
        catch (error) { state.error = describe(error); render(); }
      }),
      button(t('editor.save'), async () => {
        try {
          await validate();
          if (editor.validation && !editor.validation.ok) return;
          await request('sandbox.saveManifest', { id: editor.projectId, text: area.value });
          setNotice(t('settings.saved'));
          if (studio.refresh) await studio.refresh();
        } catch (error) { state.error = describe(error); render(); }
      }, 'primary'),
    ]);
    baseFor(epoch, [
      pageHead(t('editor.title'), `${t('editor.lede')} ${project.configPath}`),
      node('div', { className: 'manifest-split' }, [form, node('div', { className: 'panel panel-pad' }, [
        node('p', { className: 'lede', text: t('editor.needFile') }), node('p', { className: 'local-note', text: t('discover.localOnly') }),
      ])]),
      noticeLine(), errorPanel(state.error, () => { state.error = null; renderEditor(); }), actions,
    ]);
  }

  // ---------- Settings ----------

  // Settings shows effective values: stored overrides plus what main detects
  // (`settings:effective`). The first open renders at once with "Detecting…"
  // tags and fills in when detection answers; later opens use the cache.
  async function loadEffective(force = false) {
    if (typeof api.getEffectiveSettings !== 'function') return { settings: await api.getSettings(), detected: null };
    const effective = await api.getEffectiveSettings({ force });
    state.detected = effective?.detected || null;
    return effective;
  }
  function registryStatusForSettings() {
    return state.registryInfo || { status: state.catalogLoaded ? 'online' : 'unknown', count: state.catalog.length };
  }
  // Controllers & input: one row per platform in the registry + Library.
  function controllersForSettings() {
    if (state.registryInfo?.status === 'error' && !state.catalogLoaded) return { platforms: [], error: state.registryInfo.message || '' };
    if (!state.catalogLoaded) return null;
    const input = root.GCInputDefaults;
    return { platforms: input ? input.groupPlatforms(state.catalog, state.library || {}) : [] };
  }
  // The saved per-platform defaults Create preselects (Settings > Controllers & input).
  async function controllerDefaults() {
    if (!state.settings) { try { state.settings = await api.getSettings(); } catch { return {}; } }
    return state.settings?.controllers?.defaults || {};
  }
  async function preferredController(options, platform) {
    const input = root.GCInputDefaults;
    if (!input) return options?.[0]?.id || '';
    const rows = input.groupPlatforms(state.catalog || [], state.library || {});
    return input.pickController(options, platform, await controllerDefaults(), rows);
  }
  function settingsStatus(host, text) {
    const status = host.querySelector('[data-save-status]');
    if (status) status.textContent = text;
  }

  async function renderSettings(group, { force = false } = {}) {
    const epoch = state.epoch;
    const active = group || 'appearance';
    let pending = null;
    try {
      if (force || !state.detected) {
        pending = loadEffective(force);
        if (!state.settings || force) state.settings = await api.getSettings();
      } else {
        state.settings = (await loadEffective(false)).settings;
      }
    } catch (error) { showError(error, () => renderSettings(group)); return; }
    if (active === 'controllers' && ((!state.catalogLoaded && !state.registryInfo) || !state.library)) {
      Promise.all([
        state.catalogLoaded || state.registryInfo ? null : refreshRegistryStatus(),
        state.library ? null : request('library.list').then((library) => { state.library = library; }).catch(() => {}),
      ]).then(() => { if (!stale(epoch)) paintSettings(group, epoch, { keepFocus: true }); });
    }
    paintSettings(group, epoch);
    if (pending) {
      pending.then((effective) => {
        if (stale(epoch)) return;
        state.settings = effective.settings;
        paintSettings(group, epoch, { keepFocus: true });
      }).catch((error) => { if (!stale(epoch)) showError(error, () => renderSettings(group)); });
    }
  }

  function paintSettings(group, epoch, { keepFocus = false, status = '' } = {}) {
    const settings = state.settings;
    const context = { detected: state.detected, registryStatus: registryStatusForSettings(), controllers: controllersForSettings() };
    const host = html(root.GCSettingsView.render(settings, t, group, context));
    // Only the rail buttons navigate. The content section also carries
    // data-group (it records the active group), so a bare [data-group] query
    // would repaint the page on every click inside a preference control.
    host.querySelectorAll('.settings-groups [data-group]').forEach((item) => item.addEventListener('click', () => navigate(`settings/${item.dataset.group}`)));
    const form = host.querySelector('[data-settings]');
    form?.addEventListener('change', async (event) => {
      const input = event.target;
      if (!input.name) return;
      let value = input.type === 'checkbox' ? input.checked : input.value;
      if (input.type === 'number') value = Number(value);
      setPath(settings, input.name, typeof value === 'string' ? value.trim() : value);
      try {
        state.settings = await api.saveSettings(settings);
        applyPreferences(state.settings);
        // Overrides change what is effective (Python, Kiri, registry, folder).
        if (/^(runtime|registry|library)\./.test(input.name)) {
          await loadEffective(/^runtime\.(kiriPath|socket|pythonPath)$/.test(input.name));
          if (/^runtime\.pythonPath$/.test(input.name)) await studio.refreshRuntimeChips?.();
          if (/^registry\.url$/.test(input.name)) { state.catalogLoaded = false; await refreshRegistryStatus(); }
        }
        // Repaint so source tags (Default / Your setting) and the locale follow.
        if (stale(epoch)) return;
        paintSettings(group, epoch, { keepFocus: true, status: t('settings.saved') });
      } catch (error) { state.error = describe(error); render(); }
    });
    form?.addEventListener('reset', async (event) => {
      event.preventDefault();
      const name = event.target.querySelector('[data-reset-group]')?.dataset.resetGroup;
      if (!name) return;
      try {
        await api.resetSettingsGroup(name);
        state.settings = await api.getSettings();
        applyPreferences(state.settings);
        await renderSettings(name, { force: name === 'runtime' });
      } catch (error) { state.error = describe(error); render(); }
    });
    const redetect = async (target, after) => {
      target.disabled = true;
      target.setAttribute('aria-busy', 'true');
      settingsStatus(host, t('settings.redetecting'));
      try {
        await loadEffective(true);
        await studio.refreshRuntimeChips?.();
        if (after) await after();
        if (stale(epoch)) return;
        paintSettings(group, epoch, { keepFocus: true, status: t('settings.redetected') });
        const again = panel.querySelector(`[data-action="${target.dataset.action}"]`);
        if (again && typeof again.focus === 'function') again.focus();
      } catch (error) {
        target.disabled = false;
        target.removeAttribute('aria-busy');
        settingsStatus(host, describe(error).message || String(error));
      }
    };
    for (const action of ['redetect-python', 'redetect-kiri', 'redetect-all']) {
      form?.querySelector(`[data-action="${action}"]`)?.addEventListener('click', (event) => redetect(event.currentTarget));
    }
    form?.querySelector('[data-action="refresh-registry"]')?.addEventListener('click', (event) => redetect(event.currentTarget, async () => {
      state.catalogLoaded = false;
      await refreshRegistryStatus();
    }));
    form?.querySelector('[data-action="open-library-controllers"]')?.addEventListener('click', () => navigate('controllers'));
    form?.querySelectorAll('[data-action="reset-controller"]').forEach((target) => target.addEventListener('click', async () => {
      const platform = target.dataset.platform;
      const defaults = { ...(settings.controllers?.defaults || {}) };
      delete defaults[platform];
      try {
        state.settings = await api.saveSettings({ ...settings, controllers: { ...(settings.controllers || {}), defaults } });
        if (stale(epoch)) return;
        paintSettings(group, epoch, { keepFocus: true, status: t('settings.saved') });
        panel.querySelector(`[name="controllers.defaults.${String(platform).replace(/[^a-zA-Z0-9_-]/g, '')}"]`)?.focus?.();
      } catch (error) { state.error = describe(error); render(); }
    }));
    const inputTest = host.querySelector('[data-input-test]');
    if (inputTest && root.GCInputTest) {
      root.GCInputTest.mount(inputTest, {
        rows: controllersForSettings()?.platforms || [], catalog: state.catalog, library: state.library || {},
        defaults: settings.controllers?.defaults || {}, t, doc,
      });
    }
    form?.querySelector('[data-action="clear-cache"]')?.addEventListener('click', () => settingsStatus(host, t('settings.cacheUnavailable')));
    form?.querySelector('[data-action="open-folder"]')?.addEventListener('click', async () => {
      if (typeof api.openDataFolder !== 'function') { settingsStatus(host, settings.library?.dataFolder || t('settings.noFolder')); return; }
      try {
        const opened = await api.openDataFolder();
        settingsStatus(host, opened?.ok ? t('settings.folderOpened', { path: opened.path }) : (opened?.message || opened?.path || t('settings.noFolder')));
      } catch (error) { settingsStatus(host, describe(error).message || String(error)); }
    });
    if ((group || 'appearance') === 'about') {
      // The owner's full Kitty lockup (crop of assets/brand/kitty_logo.png).
      host.querySelector('.settings-section h2')?.after(node('img', {
        className: 'about-lockup', src: '../assets/brand/logo/kitty-lockup.png', alt: 'Kitty — The Game Composer', width: '320', height: '250',
      }));
      if (tour) host.querySelector('.settings-section form')?.append(button(t('tour.restart'), () => { navigate('project'); tour.restart(); focusTour(); }, 'tour-restart'));
    }
    if (status) settingsStatus(host, status);
    if (keepFocus) {
      // Repaint in place: keep the view, the scroll position and the focused control.
      const focusedName = doc.activeElement?.name || null;
      const current = panel.querySelector('.settings-layout');
      if (current && !stale(epoch)) {
        current.replaceWith(host.firstElementChild);
        if (focusedName) panel.querySelector(`[name="${String(focusedName).replace(/[^a-zA-Z0-9._-]/g, '')}"]`)?.focus?.();
        return;
      }
    }
    baseFor(epoch, [
      pageHead(t('nav.settings'), t('settings.lede')),
      host, noticeLine(), errorPanel(state.error, () => { state.error = null; renderSettings(group); }),
    ]);
  }
  function setPath(object, path, value) {
    const parts = String(path).split('.');
    let target = object;
    for (const key of parts.slice(0, -1)) target = target[key] || (target[key] = {});
    target[parts.at(-1)] = value;
  }

  // ---------- Voxel + motion bridge ----------

  let voxel = null;
  let voxelSignature = '';
  function voxelState(snapshot) {
    return routes.voxelInstances(snapshot?.instances || []);
  }
  function initVoxel() {
    const canvas = el('voxel-canvas');
    if (!canvas || !voxelModule) return;
    const snapshot = studio.snapshot?.() || { instances: [] };
    try {
      voxel = voxelModule.createVoxelScene({
        THREE: root.THREE || null,
        canvas,
        document: doc,
        state: voxelState(snapshot),
        visible: false,
        reducedMotion: state.prefs.reducedMotion,
        groundColor: themeGround() || '#edf8cc',
        selectionColor: themeToken('--ink') || '#1F2430',
        extent: 4.5, // one instance fills the stage; the camera never implies scale as data
        spacing: 4.2, // 3-wide pads + a visible gap: each instance stays its own island
        width: 640, height: 240,
      });
    } catch (error) {
      // A blocked WebGL context must not take down the shell. The text-only
      // status strip and table remain the source of truth.
      voxel = null;
    }
    if (!voxel || !voxel.available) {
      canvas.hidden = true;
      const holder = el('stage-canvas');
      if (holder) { holder.classList.add('voxel-unavailable'); holder.textContent = t('world.voxelUnavailable'); }
    }
    voxelSignature = JSON.stringify(voxelState(snapshot));
    updateVoxelSelection(snapshot);
  }
  function themeToken(name) {
    try { return root.getComputedStyle(doc.documentElement).getPropertyValue(name).trim() || null; } catch { return null; }
  }
  function themeGround() { return themeToken('--lime-soft'); }
  function syncVoxelPrefs() {
    if (!voxel) return;
    voxel.setGround?.(themeGround());
    voxel.setSelectionColor?.(themeToken('--ink'));
    voxel.setReducedMotion(state.prefs.reducedMotion);
    setVoxelVisibility();
  }
  function setVoxelVisibility() {
    if (!voxel) return;
    const visible = ['project', 'sandboxes'].includes(routeKind(state.route));
    voxel.setVisible(visible);
  }
  function updateVoxelSelection(snapshot) {
    if (!voxel) return;
    const key = snapshot?.instances?.find((item) => item.key === snapshot.selected)?.key || null;
    voxel.setSelection(key);
  }
  studio.onRendererChange = (snapshot) => {
    if (!voxel) return;
    const signature = JSON.stringify(voxelState(snapshot));
    if (signature !== voxelSignature) {
      voxelSignature = signature;
      voxel.setState(voxelState(snapshot));
    }
    updateVoxelSelection(snapshot);
  };
  if (root.addEventListener) root.addEventListener('beforeunload', () => { if (voxel) voxel.dispose(); });
  if (root.ResizeObserver && el('voxel-canvas')) {
    let lastWidth = 0;
    let lastHeight = 0;
    let queued = false;
    const observer = new root.ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (!box || !voxel || box.width <= 0 || box.height <= 0 || queued) return;
      const width = Math.round(box.width);
      const height = Math.round(box.height);
      if (Math.abs(width - lastWidth) < 2 && Math.abs(height - lastHeight) < 2) return;
      lastWidth = width; lastHeight = height;
      queued = true;
      // Resizing inside the observer callback can trigger another notification;
      // coalesce to one frame so the browser never reports an undelivered loop.
      root.requestAnimationFrame(() => { queued = false; if (voxel) voxel.resize(width, height); });
    });
    observer.observe(el('voxel-canvas'));
    if (root.addEventListener) root.addEventListener('beforeunload', () => observer.disconnect());
  }

  // ---------- Studio hero island ----------

  // Decorative only: the island carries no product state. Under reduced
  // motion it is one still frame; without WebGL the committed still image
  // (rendered from the same scene) is shown instead.
  let island = null;
  function initIsland() {
    const canvas = el('island-canvas');
    const holder = el('hero-art');
    const still = el('hero-still');
    if (!canvas || !holder) return;
    const islandModule = root.GCVoxelIsland;
    try {
      island = islandModule ? islandModule.createIslandScene({
        THREE: root.THREE || null, canvas, document: doc,
        width: canvas.clientWidth || 720, height: canvas.clientHeight || 460,
        reducedMotion: state.prefs.reducedMotion || prefersReducedMotion(), visible: true, extent: 11.5,
      }) : null;
    } catch { island = null; }
    if (!island || !island.available) {
      holder.classList.add('is-still');
      if (still) still.hidden = false;
      island = null;
      return;
    }
    if (root.ResizeObserver) {
      let queued = false;
      const observer = new root.ResizeObserver((entries) => {
        const box = entries[0]?.contentRect;
        if (!box || !island || box.width <= 0 || box.height <= 0 || queued) return;
        queued = true;
        root.requestAnimationFrame(() => { queued = false; if (island) island.resize(Math.round(box.width), Math.round(box.height)); });
      });
      observer.observe(canvas);
      if (root.addEventListener) root.addEventListener('beforeunload', () => observer.disconnect());
    }
    if (root.addEventListener) root.addEventListener('beforeunload', () => { if (island) island.dispose(); });
  }
  function prefersReducedMotion() {
    try { return Boolean(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch { return false; }
  }
  function syncIslandPrefs() {
    if (island) island.setReducedMotion(state.prefs.reducedMotion || prefersReducedMotion());
  }
  function setIslandVisibility() {
    if (island) island.setVisible(routeKind(state.route) === 'project');
  }

  // ---------- Onboarding tour ----------

  const tour = root.GCTour ? root.GCTour.createTour((() => { try { return root.localStorage; } catch { return null; } })()) : null;
  let tourTarget = null;
  function renderTour() {
    const card = el('tour');
    if (!card || !tour) return;
    const current = tour.state;
    if (tourTarget) { tourTarget.classList.remove('tour-target'); tourTarget = null; }
    // The card belongs to Studio home; its step is kept while you browse.
    card.hidden = !current.open || routeKind(state.route) !== 'project';
    if (card.hidden) return;
    const step = tour.step();
    const total = root.GCTour.STEPS.length;
    el('tour-title').textContent = t(`tour.${step.id}.title`);
    el('tour-body').textContent = t(`tour.${step.id}.body`);
    el('tour-count').textContent = root.GCTour.counter(current.index, total);
    el('tour-step-text').textContent = t('tour.step', { n: current.index + 1, total });
    el('tour-dots').replaceChildren(...root.GCTour.STEPS.map((_, index) => node('i', {
      dataset: { current: String(index === current.index), done: String(index < current.index) },
    })));
    el('tour-next-label').textContent = current.index === total - 1 ? t('tour.done') : t('tour.next');
    if (step.target) {
      tourTarget = doc.querySelector(step.target);
      if (tourTarget) tourTarget.classList.add('tour-target');
    }
  }
  function focusTour() {
    renderTour();
    el('tour-next')?.focus();
  }
  if (tour) {
    tour.subscribe(renderTour);
    el('tour-next')?.addEventListener('click', () => {
      const wasLast = tour.state.index === root.GCTour.STEPS.length - 1;
      tour.next();
      if (wasLast) el('project-title')?.focus();
    });
    el('tour-skip')?.addEventListener('click', () => { tour.skip(); el('project-title')?.focus(); });
    el('tour')?.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') { event.preventDefault(); tour.skip(); el('project-title')?.focus(); }
      else if (event.key === 'ArrowRight') { event.preventDefault(); tour.next(); }
      else if (event.key === 'ArrowLeft') { event.preventDefault(); tour.back(); }
    });
  }

  // ---------- Events ----------

  doc.querySelectorAll('[data-route]').forEach((item) => item.addEventListener('click', () => navigate(item.dataset.route)));
  panel.addEventListener('keydown', (event) => {
    if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    const items = [...panel.querySelectorAll('[data-nav-key]')];
    const index = items.indexOf(doc.activeElement);
    if (index < 0) return;
    event.preventDefault();
    const next = items[event.key === 'ArrowDown' ? Math.min(index + 1, items.length - 1) : Math.max(index - 1, 0)];
    next.focus();
  });

  async function startup() {
    try { await applyPreferences(await api.getSettings()); } catch { applyPreferences(null); }
    initVoxel();
    initIsland();
    navigate('project');
    renderTour();
    refreshRegistryStatus();
  }
  Object.assign(studio, { navigate, back, route: () => state.route, applyPreferences, tour });
  startup();
}(typeof window !== 'undefined' ? window : null));
