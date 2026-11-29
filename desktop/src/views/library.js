// Library view: consoles, games (add file/folder, edit metadata, favorite),
// controllers, plus saved console/controller configurations. Pure (UMD); every
// user/registry string is escaped; `t` localizes. The shell owns the DOM and
// the Python calls; this module only renders markup and shapes form data.
(function (root, factory) { const value = factory(); if (typeof module === 'object' && module.exports) module.exports = value; else root.GCLibraryView = value; })(typeof window !== 'undefined' ? window : globalThis, function () {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const KINDS = Object.freeze({ consoles: 'console', games: 'game', controllers: 'controller' });
  const ADD_KEY = Object.freeze({ consoles: 'library.addConsole', games: 'library.addGame', controllers: 'library.addController' });
  const NETWORK_MODES = Object.freeze(['bridge', 'none']);

  // One line under the card title: platform plus the saved settings.
  // `items` (the whole library) lets a game show its saved console by name.
  function summary(item, kind, t = k => k, items = null) {
    if (kind === 'games') {
      const console = (items?.consoles || []).find((entry) => entry.id === item.consoleId);
      return [item.platform, console?.name || item.consoleId].filter(Boolean).join(' · ');
    }
    if (item.source === 'url' || (item.source === 'local' && kind !== 'games')) {
      const where = item.source === 'url' ? t('library.fromUrl') : (item.role === 'build' ? t('library.fromFolder') : t('library.fromFile'));
      return [kind === 'controllers' ? (item.platforms || []).join('/') : item.platform, item.baseId, where].filter(Boolean).join(' · ');
    }
    if (item.source !== 'config') return item.platform || '';
    if (kind === 'consoles') {
      const s = item.settings || {};
      const parts = [item.platform, item.baseId];
      if (s.cpus !== undefined) parts.push(t('library.cpusValue', { count: s.cpus }));
      if (s.memory) parts.push(s.memory);
      if (s.port !== undefined) parts.push(t('library.portValue', { port: s.port }));
      if (s.network) parts.push(t('library.networkValue', { mode: s.network }));
      return parts.filter(Boolean).join(' · ');
    }
    const mapped = Object.keys(item.mapping || {}).length;
    return [(item.platforms || []).join('/'), item.baseId, t('library.gamepadsValue', { count: item.gamepads ?? 0 }),
      mapped ? t('library.remapsValue', { count: mapped }) : ''].filter(Boolean).join(' · ');
  }

  // Empty state keeps the "library is empty" line and adds the tab's one next step.
  // When another tab already has entries, "your library is empty" would be
  // false: say this tab is empty instead.
  function emptyState(kind, t = k => k, items = null) {
    const others = Object.keys(ADD_KEY).some((other) => other !== kind && ((items && items[other]) || []).length);
    const title = others ? t(`empty.libraryKind.${kind}`) : t('empty.library');
    return `<section data-empty="${esc(kind)}"><p>${esc(title)}</p><p>${esc(t(`library.empty.${kind}`))}</p>`
      + `<button type="button" class="primary" data-action="add" data-kind="${esc(kind)}">${esc(t(ADD_KEY[kind]))}</button></section>`;
  }

  // `coverFor(item, kind)` may return a local image URL for the cover band.
  function render(items, kind, t = k => k, coverFor = null) {
    const list = (items && items[kind]) || [];
    if (!list.length) return emptyState(kind, t, items);
    const cover = (item) => {
      const src = typeof coverFor === 'function' ? coverFor(item, kind) : '';
      return src ? `<div class="cover"><img src="${esc(src)}" alt="" aria-hidden="true"></div>` : '';
    };
    const editable = (item) => kind === 'games' || item.source === 'config';
    return list.map(item => `<article data-id="${esc(item.id)}" data-source="${esc(item.source || '')}">
  ${cover(item)}
  <h2>${esc(item.title || item.name)}</h2>
  <p>${esc(summary(item, kind, t, items))}</p>
  ${kind === 'games' ? `<button type="button" aria-pressed="${Boolean(item.favorite)}" data-favorite="${esc(item.id)}">${item.favorite ? '★' : '☆'}</button>` : ''}
  <div class="card-actions">${editable(item) ? `<button type="button" data-action="edit" data-id="${esc(item.id)}">${esc(t('library.edit'))}</button>` : ''}<button type="button" class="danger" data-action="remove" data-id="${esc(item.id)}" data-name="${esc(item.title || item.name || item.id)}" aria-label="${esc(t('library.removeNamed', { name: item.title || item.name || item.id }))}">${esc(t('library.remove'))}</button></div>
</article>`).join('');
  }

  // Adding a local game accepts ANY file or folder; console is a picker; cover optional.
  function localGameInput(t = k => k) {
    return `<form data-action="add-local-game">
  <label>${esc(t('library.gameFile'))}<input type="file" name="file"></label>
  <label>${esc(t('library.title'))}<input name="title" required></label>
  <label>${esc(t('library.console'))}<select name="consoleId" required></select></label>
  <label>${esc(t('library.cover'))}<input name="cover" type="file" accept="image/*"></label>
  <button type="submit">${esc(t('library.addGame'))}</button>
</form>`;
  }

  // ---------- Form models (pure) ----------

  const byId = (list, id) => (list || []).find((entry) => entry && entry.id === id) || null;

  // Console form values: saved settings win, then the registry console's manifest defaults.
  function consoleFormModel(base, item = null) {
    const manifest = base?.manifest || {};
    const saved = item?.settings || {};
    return {
      baseId: base?.id || item?.baseId || '',
      name: item?.name || base?.name || '',
      cpus: saved.cpus ?? manifest.resources?.cpus ?? '',
      memory: saved.memory ?? manifest.resources?.memory ?? '',
      port: saved.port ?? manifest.outputs?.port ?? '',
      network: saved.network ?? 'bridge',
    };
  }

  // Controller form: one row per button with the controller's own targets.
  function controllerFormModel(base, item = null) {
    const defaults = base?.defaultMapping || {};
    const firstPlatform = Object.keys(defaults)[0];
    const fallback = (firstPlatform && defaults[firstPlatform]) || {};
    const saved = item && item.baseId === base?.id ? (item.mapping || {}) : {};
    const buttons = base?.buttons || Object.keys(fallback);
    const targets = base?.targets || [...new Set(Object.values(fallback))];
    return {
      baseId: base?.id || item?.baseId || '',
      name: item?.name || base?.name || '',
      gamepads: item?.gamepads ?? base?.gamepads ?? 1,
      rows: buttons.map((button) => ({ button, target: saved[button] ?? fallback[button] ?? '', targets })),
    };
  }

  // What the shell sends to Python. Empty strings drop out so Python keeps defaults.
  function consolePayload(values) {
    const settings = {};
    for (const key of ['cpus', 'memory', 'port', 'network']) {
      const value = String(values[key] ?? '').trim();
      if (value) settings[key] = value;
    }
    return { baseId: String(values.baseId || ''), name: String(values.name || '').trim(), settings };
  }
  function controllerPayload(values) {
    const mapping = {};
    for (const row of values.rows || []) if (row.target) mapping[row.button] = row.target;
    return { baseId: String(values.baseId || ''), name: String(values.name || '').trim(), gamepads: Number(values.gamepads), mapping };
  }

  // Client-side checks mirror Python's so the form can say what is wrong before a round trip.
  function validateConsole(values, t = k => k) {
    const errors = [];
    if (!values.baseId) errors.push(t('library.errorBase'));
    if (!String(values.name || '').trim()) errors.push(t('library.errorName'));
    const cpus = String(values.cpus ?? '').trim();
    if (cpus && !(Number(cpus) > 0 && Number(cpus) <= 256)) errors.push(t('library.errorCpus'));
    const memory = String(values.memory ?? '').trim();
    if (memory && !/^[1-9][0-9]*(Ki|Mi|Gi|Ti|K|M|G|T)?B?$/.test(memory)) errors.push(t('library.errorMemory'));
    const port = String(values.port ?? '').trim();
    if (port && !(/^\d+$/.test(port) && Number(port) >= 1 && Number(port) <= 65535)) errors.push(t('library.errorPort'));
    if (values.network && !NETWORK_MODES.includes(values.network)) errors.push(t('library.errorNetwork'));
    return errors;
  }
  function validateController(values, t = k => k) {
    const errors = [];
    if (!values.baseId) errors.push(t('library.errorBase'));
    if (!String(values.name || '').trim()) errors.push(t('library.errorName'));
    const pads = Number(values.gamepads);
    if (!Number.isInteger(pads) || pads < 0 || pads > 8) errors.push(t('library.errorGamepads'));
    return errors;
  }
  function validateGame(values, t = k => k, editing = false) {
    const errors = [];
    if (!editing && !String(values.path || '').trim()) errors.push(t('library.errorFile'));
    if (!String(values.name || '').trim()) errors.push(t('library.errorName'));
    if (!values.consoleId) errors.push(t('library.errorConsole'));
    return errors;
  }

  // ---------- Create flow: pick saved items ----------

  // Saved items first (so the user's own setup is the default), then registry entries not already listed.
  function createChoices(library, catalog = []) {
    const registry = (kind) => (catalog || []).filter((entry) => entry.kind === kind);
    const merge = (saved, extra) => {
      const seen = new Set();
      return [...saved, ...extra].filter((entry) => entry && entry.id && !seen.has(entry.id) && seen.add(entry.id));
    };
    // A Library item saved straight from the registry has no platforms list: use its registry entry's mapping.
    const base = (entry) => (catalog || []).find((item) => item && item.kind === 'controller' && item.id === (entry.baseId || entry.id));
    const label = (entry, mine) => ({ id: entry.id, name: mine ? `${entry.name || entry.id} · ${mine}` : (entry.name || entry.id),
      platform: entry.platform || '', platforms: entry.platforms || Object.keys(entry.defaultMapping || base(entry)?.defaultMapping || {}), saved: Boolean(mine) });
    return {
      games: (library?.games || []).map((game) => ({ id: game.id, name: game.title || game.name || game.id, platform: game.platform || '', consoleId: game.consoleId || '' })),
      consoles: merge((library?.consoles || []).map((entry) => label(entry, 'library')), registry('console').map((entry) => label(entry, ''))),
      controllers: merge((library?.controllers || []).map((entry) => label(entry, 'library')), registry('controller').map((entry) => label(entry, ''))),
    };
  }

  // Defaults when a game is picked: its own console, then the platform's
  // default controller from Settings > Controllers & input (`defaults`, with
  // the suggestion `rows` from input-defaults.js), else the first compatible one.
  function defaultsForGame(gameId, choices, current = {}, defaults = {}, rows = []) {
    const game = byId(choices.games, gameId);
    if (!game) return { consoleId: current.consoleId || '', controllerId: current.controllerId || '' };
    const consoleOk = (id) => { const entry = byId(choices.consoles, id); return entry && (!game.platform || !entry.platform || entry.platform === game.platform); };
    const controllerOk = (id) => { const entry = byId(choices.controllers, id); return entry && (!game.platform || !entry.platforms.length || entry.platforms.includes(game.platform)); };
    const consoleId = consoleOk(current.consoleId) ? current.consoleId
      : consoleOk(game.consoleId) ? game.consoleId
        : (choices.consoles.find((entry) => consoleOk(entry.id))?.id || '');
    const fits = choices.controllers.filter((entry) => controllerOk(entry.id));
    const want = game.platform && defaults && Object.prototype.hasOwnProperty.call(defaults, game.platform) ? defaults[game.platform] : '';
    const suggested = (rows || []).find((row) => row.platform === game.platform)?.suggested || '';
    const controllerId = controllerOk(current.controllerId) ? current.controllerId
      : controllerOk(want) ? want
        : controllerOk(suggested) ? suggested
          : (fits[0]?.id || '');
    return { consoleId, controllerId };
  }

  return {
    KINDS, ADD_KEY, NETWORK_MODES, render, emptyState, summary, localGameInput,
    consoleFormModel, controllerFormModel, consolePayload, controllerPayload,
    validateConsole, validateController, validateGame, createChoices, defaultsForGame,
  };
});
