// Controllers & input (Settings): one row per platform with its default
// controller, resolved from registry + Library controllers. Pure UMD module,
// no DOM: used by the Settings view, the Create flow preselection and the
// Test input panel.
//
// The stored setting is `controllers.defaults[platform] = controllerId`.
// Create reads it: a saved default that is still offered for the platform
// wins; otherwise the suggested controller (Library first, then the most
// specific registry pad, then generic pads, then virtual ones).
(function (root, factory) { const value = factory(); if (typeof module === 'object' && module.exports) module.exports = value; else root.GCInputDefaults = value; })(typeof window !== 'undefined' ? window : globalThis, function () {
  // Clean platform names, in display order. Unknown platforms follow, A to Z.
  const PLATFORM_NAMES = Object.freeze({
    nes: 'NES', snes: 'SNES', n64: 'Nintendo 64', gb: 'Game Boy', gbc: 'Game Boy Color', gba: 'Game Boy Advance',
    vb: 'Virtual Boy', a2600: 'Atari 2600', a5200: 'Atari 5200', a7800: 'Atari 7800', lynx: 'Atari Lynx', sms: 'Master System',
    gg: 'Game Gear', md: 'Mega Drive', sega32x: 'Sega 32X', pce: 'PC Engine', ngp: 'Neo Geo Pocket', ws: 'WonderSwan',
  });
  const ORDER = Object.keys(PLATFORM_NAMES);
  const own = (object, key) => Boolean(object) && Object.prototype.hasOwnProperty.call(object, key);

  function platformName(platform, consoleName = '') {
    const id = String(platform || '').toLowerCase();
    if (own(PLATFORM_NAMES, id)) return PLATFORM_NAMES[id];
    const named = String(consoleName || '').split(' (')[0].trim();
    return named || id.toUpperCase();
  }

  // Platforms a controller entry maps: its saved list, else its own mapping,
  // else its registry base (a Library item saved straight from the registry).
  function controllerPlatforms(entry, registryById = new Map()) {
    if (Array.isArray(entry?.platforms) && entry.platforms.length) return entry.platforms.map(String);
    const mapping = entry?.defaultMapping || registryById.get(entry?.baseId || entry?.id)?.defaultMapping;
    return mapping && typeof mapping === 'object' ? Object.keys(mapping) : [];
  }

  // Registry ordering for a platform: dedicated pads first, generic pads next,
  // virtual (phone) last; catalog order breaks ties.
  function specificity(entry, platforms) {
    const virtual = entry?.virtual || /phone|virtual/i.test(`${entry?.id || ''}`) ? 1 : 0;
    return virtual * 1000 + platforms.length;
  }

  function byOrder(a, b) {
    const ia = ORDER.indexOf(a.platform); const ib = ORDER.indexOf(b.platform);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? ORDER.length : ia) - (ib === -1 ? ORDER.length : ib);
    return a.name.localeCompare(b.name);
  }

  // [{ platform, name, consoles: [{ id, name, source }], options: [{ id, name, source }], suggested }]
  function groupPlatforms(catalog = [], library = {}) {
    const entries = Array.isArray(catalog) ? catalog.filter(Boolean) : [];
    const registryControllers = entries.filter((entry) => entry.kind === 'controller' && entry.id);
    const registryById = new Map(registryControllers.map((entry) => [entry.id, entry]));
    const rows = new Map();
    const rowFor = (platform, consoleName) => {
      const id = String(platform || '').toLowerCase();
      if (!id) return null;
      if (!rows.has(id)) rows.set(id, { platform: id, name: platformName(id, consoleName), consoles: [], options: [], suggested: '' });
      return rows.get(id);
    };
    const addConsole = (entry, source) => {
      const row = rowFor(entry?.platform, entry?.name);
      if (row && entry.id && !row.consoles.some((item) => item.id === entry.id)) row.consoles.push({ id: entry.id, name: entry.name || entry.id, source });
    };
    for (const entry of entries) if (entry.kind === 'console') addConsole(entry, 'registry');
    for (const entry of library?.consoles || []) addConsole(entry, 'library');
    for (const game of library?.games || []) rowFor(game?.platform);

    const saved = (library?.controllers || []).filter((entry) => entry && entry.id)
      .map((entry) => ({ entry, platforms: controllerPlatforms(entry, registryById), source: 'library' }));
    const registry = registryControllers
      .map((entry) => ({ entry, platforms: controllerPlatforms(entry), source: 'registry' }));
    for (const row of rows.values()) {
      const fits = (item) => item.platforms.includes(row.platform);
      const mine = saved.filter(fits);
      const theirs = registry.filter(fits).filter((item) => !mine.some((m) => m.entry.id === item.entry.id))
        .map((item, index) => ({ ...item, index, rank: specificity(item.entry, item.platforms) }))
        .sort((a, b) => a.rank - b.rank || a.index - b.index);
      row.options = [...mine, ...theirs].map(({ entry, source }) => ({ id: entry.id, name: entry.name || entry.id, source, baseId: entry.baseId || '' }));
      row.suggested = row.options[0]?.id || '';
    }
    return [...rows.values()].sort(byOrder);
  }

  // { id, source: 'saved'|'suggested'|'none', stale } for one platform row.
  function resolveDefault(row, defaults = {}) {
    const want = own(defaults, row?.platform) ? defaults[row.platform] : '';
    if (want && (row?.options || []).some((option) => option.id === want)) return { id: want, source: want === row.suggested ? 'suggested' : 'saved', stale: '' };
    if (row?.suggested) return { id: row.suggested, source: 'suggested', stale: want || '' };
    return { id: '', source: 'none', stale: want || '' };
  }

  // Create preselection: the saved default when it is in this picker's
  // options, else the platform's suggestion when offered, else the first option.
  function pickController(options = [], platform = '', defaults = {}, rows = []) {
    const ids = (options || []).map((option) => option?.id).filter(Boolean);
    const want = platform && own(defaults, platform) ? defaults[platform] : '';
    if (want && ids.includes(want)) return want;
    const suggested = (rows || []).find((row) => row.platform === platform)?.suggested;
    if (suggested && ids.includes(suggested)) return suggested;
    return ids[0] || '';
  }

  // ---------- Test input ----------

  // W3C "standard" gamepad layout, by button index, named like registry targets.
  const STANDARD_BUTTONS = Object.freeze(['south', 'east', 'west', 'north', 'lb', 'rb', 'lt', 'rt', 'back', 'start', 'ls', 'rs', 'up', 'down', 'left', 'right', 'guide']);
  const DPAD = Object.freeze(['up', 'down', 'left', 'right']);

  function pressedTargets(gamepad) {
    const out = new Set();
    (gamepad?.buttons || []).forEach((button, index) => {
      const down = typeof button === 'object' ? Boolean(button?.pressed) : Boolean(button);
      if (down && STANDARD_BUTTONS[index]) out.add(STANDARD_BUTTONS[index]);
    });
    if (DPAD.some((name) => out.has(name))) out.add('dpad');
    return out;
  }

  // Control rows for a profile on a platform: [{ control, target, key }].
  function mappingRows(profile, platform, registryById = new Map()) {
    const base = registryById.get(profile?.baseId) || registryById.get(profile?.id) || profile || {};
    const mapping = base.defaultMapping || {};
    const forPlatform = { ...(mapping[platform] || Object.values(mapping)[0] || {}), ...(profile?.mapping || {}) };
    const keys = base.keyboardFallback || profile?.keyboardFallback || {};
    const controls = [...new Set([...(base.buttons || []), ...Object.keys(forPlatform), ...Object.keys(keys)])];
    return controls.map((control) => ({ control, target: forPlatform[control] || '', key: keys[control] || '' }));
  }

  // Does a keyboard event press the key a fallback label names ("X", "Enter", "Arrow keys", "Shift")?
  function keyMatches(label, event) {
    const want = String(label || '').trim().toLowerCase();
    const key = String(event?.key || '').toLowerCase();
    const code = String(event?.code || '').toLowerCase();
    if (!want || (!key && !code)) return false;
    if (/arrow/.test(want) && !/^arrow(up|down|left|right)$/.test(want.replace(/\s+/g, ''))) return /^arrow/.test(key);
    const words = want.split(/\s*(?:\/|,| or )\s*/).filter(Boolean);
    return words.some((word) => {
      const compact = word.replace(/\s+/g, '');
      return key === compact || code === compact || code === `key${compact}` || code === `digit${compact}` || (compact === 'space' && key === ' ');
    });
  }

  return Object.freeze({
    PLATFORM_NAMES, STANDARD_BUTTONS,
    platformName, controllerPlatforms, groupPlatforms, resolveDefault, pickController,
    pressedTargets, mappingRows, keyMatches,
  });
});
