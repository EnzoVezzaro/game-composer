// Settings view: grouped screens. Pure renderer (UMD); all strings via `t`;
// all configured values escaped. Persistence lives in settings-store.cjs.
//
// Every field shows its *effective* value: the stored override when there is
// one, otherwise what the app detected (main process, `settings:effective`)
// or the schema default. A tag under each field says which, so a known value
// never looks blank and an unknown one says why.
(function (root, factory) { const value = factory(root); if (typeof module === 'object' && module.exports) module.exports = value; else root.GCSettingsView = value; })(typeof window !== 'undefined' ? window : globalThis, function (root) {
  const PRODUCT = (root && root.GCProduct) || (typeof require === 'function' ? require('../product.js') : null);
  const SCHEMA = (root && root.GCSettingsSchema) || (typeof require === 'function' ? require('../settings-schema.js') : null);
  const PRODUCT_NAME = (PRODUCT && PRODUCT.PRODUCT_NAME) || '';
  const DEFAULTS = (SCHEMA && SCHEMA.defaults) || {};
  const groups = ['appearance', 'language', 'runtime', 'registry', 'library', 'sandboxes', 'controllers', 'menuBar', 'about'];
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const idFor = name => `setting-${String(name).replace(/[^a-zA-Z0-9]+/g, '-')}`;

  // ---------- effective values ----------

  // { value, source: 'override'|'detected'|'default'|'missing'|'detecting', detail }
  function stored(value, fallback) {
    const isSet = value !== undefined && value !== null && value !== '';
    const effective = isSet ? value : fallback;
    return { value: effective, source: isSet && String(effective) !== String(fallback) ? 'override' : 'default', detail: '' };
  }
  function detectedOr(override, detected, { detecting, where = '', reason = '' }) {
    if (override) return { value: override, source: 'override', detail: detected && detected !== override ? detected : '' };
    if (detected) return { value: detected, source: 'detected', detail: where };
    if (detecting) return { value: '', source: 'detecting', detail: '' };
    return { value: '', source: 'missing', detail: reason };
  }

  function tag(t, eff) {
    const text = {
      override: t('settings.src.override'),
      detected: eff.detail ? t('settings.src.detectedFrom', { where: eff.detail }) : t('settings.src.detected'),
      default: t('settings.src.default'),
      detecting: t('settings.src.detecting'),
      missing: t('settings.src.missing'),
    }[eff.source] || '';
    const extra = eff.source === 'override' && eff.detail ? ` · ${t('settings.src.detectedWas', { value: eff.detail })}`
      : eff.source === 'missing' && eff.detail ? ` · ${eff.detail}` : '';
    return `<small class="settings-source" data-source="${escape(eff.source)}">${escape(text + extra)}</small>`;
  }

  // ---------- controls (v6: .button, styled inputs/selects, .switch) ----------

  const actionButton = (t, action, labelKey, ariaKey, extra = '') =>
    `<button type="button" class="button small" data-action="${action}" aria-label="${escape(t(ariaKey))}"${extra}>${escape(t(labelKey))}</button>`;

  function row(t, label, name, control, eff, actions = '') {
    return `<div class="settings-row" data-setting="${escape(name)}">` +
      `<label for="${idFor(name)}">${escape(label)}</label>` +
      `<div class="settings-control"><div class="settings-inline">${control}${actions}</div>${eff ? tag(t, eff) : ''}</div></div>`;
  }
  function input(t, label, name, eff, { type = 'text', actions = '', placeholder = '' } = {}) {
    const control = `<input id="${idFor(name)}" name="${name}" type="${type}" value="${escape(eff.value)}"${type === 'number' ? ' step="any"' : ''}${placeholder ? ` placeholder="${escape(placeholder)}"` : ''} spellcheck="false">`;
    return row(t, label, name, control, eff, actions);
  }
  function select(t, label, name, eff, options, actions = '') {
    const control = `<select id="${idFor(name)}" name="${name}">${options.map(([key, text]) => `<option value="${escape(key)}"${String(eff.value) === String(key) ? ' selected' : ''}>${escape(text)}</option>`).join('')}</select>`;
    return row(t, label, name, control, eff, actions);
  }
  function toggle(t, label, name, eff) {
    const control = `<input id="${idFor(name)}" class="switch" name="${name}" type="checkbox" role="switch"${eff.value ? ' checked' : ''}>`;
    return row(t, label, name, control, eff);
  }
  function fact(t, label, key, value, eff, actions = '') {
    return `<div class="settings-row settings-fact" data-fact="${escape(key)}"><span class="settings-label">${escape(label)}</span>` +
      `<div class="settings-control"><div class="settings-inline"><output ${key === 'kiriVersion' ? 'data-kiri-version ' : ''}data-value="${escape(key)}">${escape(value || '—')}</output>${actions}</div>${eff ? tag(t, eff) : ''}</div></div>`;
  }
  const heading = text => `<h3 class="settings-subhead">${escape(text)}</h3>`;

  // ---------- reasons ----------

  function kiriReason(t, kiri) {
    if (!kiri) return '';
    if (kiri.reason === 'not-found') return t('settings.why.kiriNotFound');
    if (kiri.reason === 'override-missing') return t('settings.why.kiriOverrideMissing');
    if (kiri.reason === 'no-daemon') return t('settings.why.kiriNoDaemon', { detail: kiri.detail || '' });
    return kiri.detail || '';
  }
  function pythonReason(t, python) {
    if (!python || python.ok) return '';
    if (python.reason === 'missing-deps') return t('settings.why.pythonMissingDeps', { missing: (python.missing || []).join(', ') });
    if (python.reason === 'no-python') return t('settings.why.pythonNotFound');
    return python.message || '';
  }
  function factsReason(t, part) {
    if (!part || !part.reason) return '';
    if (part.reason === 'no-python') return t('settings.why.needsPython');
    return t('settings.why.probeFailed', { detail: part.detail || '' });
  }

  // ---------- sections ----------

  function render(settings, t = key => key, group = 'appearance', context = {}) {
    const s = settings || {};
    const ctx = context || {};
    const detected = ctx.detected || null;
    const detecting = !detected;
    const appearance = s.appearance || {};
    const runtime = s.runtime || {};
    const registry = s.registry || {};
    const library = s.library || {};
    const sandboxes = s.sandboxes || {};
    const controllers = s.controllers || {};
    const D = DEFAULTS;
    const kiri = detected?.kiri || null;
    const python = detected?.python || null;
    const app = detected?.app || {};

    const sections = {
      appearance: () =>
        select(t, t('settings.theme'), 'appearance.theme', stored(appearance.theme, D.appearance?.theme ?? 'system'), [['system', t('settings.themeSystem')], ['light', t('settings.themeLight')], ['dark', t('settings.themeDark')]]) +
        input(t, t('settings.accent'), 'appearance.accent', stored(appearance.accent, D.appearance?.accent ?? 'blue')) +
        select(t, t('settings.density'), 'appearance.density', stored(appearance.density, D.appearance?.density ?? 'comfortable'), [['comfortable', t('settings.densityComfortable')], ['compact', t('settings.densityCompact')]]) +
        toggle(t, t('settings.reducedMotion'), 'appearance.reducedMotion', stored(Boolean(appearance.reducedMotion), Boolean(D.appearance?.reducedMotion))),

      language: () => select(t, t('settings.language'), 'language', stored(s.language, D.language ?? 'en'), [['en', t('settings.langEn')], ['es', t('settings.langEs')]]),

      runtime: () => {
        const redetectKiri = actionButton(t, 'redetect-kiri', 'settings.redetect', 'settings.redetectKiri');
        const redetectPython = actionButton(t, 'redetect-python', 'settings.redetect', 'settings.redetectPython');
        const kiriPath = detectedOr(runtime.kiriPath, kiri?.executable && kiri.source !== 'override' ? kiri.executable : '', { detecting, where: kiri?.source, reason: kiriReason(t, kiri) });
        const kiriVersion = kiri?.version
          ? { value: kiri.version, source: 'detected', detail: kiri.engine ? t('settings.src.engine', { version: kiri.engine }) : '' }
          : detecting ? { value: '', source: 'detecting', detail: '' } : { value: '', source: 'missing', detail: kiriReason(t, kiri) };
        const socket = detectedOr(runtime.socket, kiri?.socketSource && kiri.socketSource !== 'override' ? kiri.socket : '', { detecting, where: kiri?.socketSource, reason: t('settings.why.socketNotFound') });
        const pythonPath = detectedOr(runtime.pythonPath, python?.ok && python.source !== 'Settings override' ? python.executable : '', { detecting, where: python?.source, reason: pythonReason(t, python) });
        const pythonVersion = python?.ok
          ? { value: python.version, source: 'detected', detail: python.source }
          : detecting ? { value: '', source: 'detecting', detail: '' } : { value: '', source: 'missing', detail: pythonReason(t, python) };
        return heading(t('settings.kiriHeading')) +
          input(t, t('settings.kiriPath'), 'runtime.kiriPath', kiriPath, { actions: redetectKiri }) +
          fact(t, t('settings.kiriVersion'), 'kiriVersion', kiriVersion.value, kiriVersion) +
          input(t, t('settings.socket'), 'runtime.socket', socket) +
          heading(t('settings.pythonHeading')) +
          input(t, t('settings.pythonPath'), 'runtime.pythonPath', pythonPath, { actions: redetectPython }) +
          fact(t, t('settings.pythonVersion'), 'pythonVersion', pythonVersion.value, pythonVersion) +
          heading(t('settings.sandboxDefaults')) +
          input(t, t('settings.defaultCpus'), 'runtime.defaultCpus', stored(runtime.defaultCpus, D.runtime?.defaultCpus ?? 2), { type: 'number' }) +
          input(t, t('settings.defaultMemory'), 'runtime.defaultMemory', stored(runtime.defaultMemory, D.runtime?.defaultMemory ?? '512MiB')) +
          input(t, t('settings.portRange'), 'runtime.portStart', stored(runtime.portStart, D.runtime?.portStart ?? 8080), { type: 'number' }) +
          input(t, t('settings.portEnd'), 'runtime.portEnd', stored(runtime.portEnd, D.runtime?.portEnd ?? 8180), { type: 'number' });
      },

      registry: () => {
        const reg = detected?.registry || {};
        const url = detectedOr(registry.url, reg.url, { detecting, where: t('settings.src.pinnedIndex'), reason: factsReason(t, reg) });
        const commit = (/\/([0-9a-f]{40})\//.exec(reg.url || '') || [])[1] || '';
        const pinned = registry.pinnedVersion
          ? { value: registry.pinnedVersion, source: 'override', detail: '' }
          : detectedOr('', commit ? commit.slice(0, 12) : '', { detecting, where: t('settings.src.fromIndexUrl'), reason: factsReason(t, reg) });
        const status = ctx.registryStatus || { status: 'unknown', count: 0 };
        const statusText = {
          online: t('settings.registryOnline', { count: status.count }),
          offline: t('settings.registryOffline', { count: status.count }),
          error: t('settings.registryError'),
          checking: t('settings.registryChecking'),
        }[status.status] || t('settings.registryUnknown');
        const statusEff = status.status === 'online' || status.status === 'offline'
          ? { value: statusText, source: 'detected', detail: '' }
          : status.status === 'checking' ? { value: '', source: 'detecting', detail: '' }
            : { value: '', source: 'missing', detail: status.status === 'error' ? (status.message || '') : t('settings.why.registryNotRead') };
        const cacheDir = reg.cacheDir
          ? { value: reg.cacheDir, source: 'detected', detail: '' }
          : detecting ? { value: '', source: 'detecting', detail: '' } : { value: '', source: 'missing', detail: factsReason(t, reg) };
        return fact(t, t('settings.registryStatus'), 'registryStatus', statusText, statusEff, actionButton(t, 'refresh-registry', 'settings.refresh', 'settings.refreshRegistry')) +
          input(t, t('settings.registryUrl'), 'registry.url', url) +
          input(t, t('settings.pinnedVersion'), 'registry.pinnedVersion', pinned) +
          input(t, t('settings.cacheSize'), 'registry.cacheSizeMb', stored(registry.cacheSizeMb, D.registry?.cacheSizeMb ?? 512), { type: 'number' }) +
          fact(t, t('settings.cacheFolder'), 'cacheFolder', cacheDir.value, cacheDir,
            actionButton(t, 'clear-cache', 'settings.clearCache', 'settings.clearCacheLabel', ' disabled aria-describedby="clear-cache-why"')) +
          `<p class="settings-note" id="clear-cache-why">${escape(t('settings.cacheUnavailable'))}</p>` +
          toggle(t, t('settings.offline'), 'registry.offline', stored(Boolean(registry.offline), Boolean(D.registry?.offline)));
      },

      library: () => {
        const lib = detected?.library || {};
        const folder = detectedOr(library.dataFolder, lib.dataFolder, { detecting, where: t('settings.src.platformFolder'), reason: factsReason(t, lib) });
        return input(t, t('settings.dataFolder'), 'library.dataFolder', folder, {
          actions: actionButton(t, 'open-folder', 'settings.openInFinder', 'settings.openFolderLabel', folder.value ? '' : ' disabled'),
        });
      },

      sandboxes: () =>
        select(t, t('settings.restart'), 'sandboxes.restart', stored(sandboxes.restart, D.sandboxes?.restart ?? 'never'), [['never', t('settings.restartNever')], ['onLaunch', t('settings.restartOnLaunch')], ['always', t('settings.restartAlways')]]) +
        toggle(t, t('settings.confirmDown'), 'sandboxes.confirmDown', stored(sandboxes.confirmDown !== false, D.sandboxes?.confirmDown !== false)) +
        toggle(t, t('settings.keepData'), 'sandboxes.keepData', stored(sandboxes.keepData !== false, D.sandboxes?.keepData !== false)),

      controllers: () => {
        const saved = controllers.defaults || {};
        const platforms = Array.isArray(ctx.controllers?.platforms) ? ctx.controllers.platforms : [];
        const seen = new Set();
        const rows = platforms.map((entry) => {
          seen.add(entry.platform);
          const options = (entry.options || []).map(option => [option.id, option.name || option.id]);
          const fallback = options[0]?.[0] || '';
          const value = saved[entry.platform];
          const eff = value
            ? { value, source: value === fallback ? 'default' : 'override', detail: '' }
            : fallback ? { value: fallback, source: 'detected', detail: t('settings.src.registryDefault') } : { value: '', source: 'missing', detail: t('settings.why.noController') };
          if (value && !options.some(([id]) => id === value)) options.push([value, value]);
          const label = entry.consoleName ? `${entry.consoleName} (${entry.platform})` : entry.platform;
          return options.length ? select(t, label, `controllers.defaults.${entry.platform}`, eff, options) : fact(t, label, `controller-${entry.platform}`, '', eff);
        });
        for (const [key, value] of Object.entries(saved)) {
          if (seen.has(key)) continue;
          rows.push(input(t, key, `controllers.defaults.${key}`, { value, source: 'override', detail: '' }));
        }
        const lede = `<p class="settings-note">${escape(t('settings.controllerDefaults'))}</p>`;
        if (rows.length) return lede + rows.join('');
        const why = ctx.controllers?.error ? t('settings.why.registryUnavailable', { detail: ctx.controllers.error }) : ctx.controllers ? t('settings.noControllers') : t('settings.src.detecting');
        return lede + `<p class="settings-note" data-source="${ctx.controllers ? 'missing' : 'detecting'}">${escape(why)}</p>`;
      },

      menuBar: () => toggle(t, t('settings.showInMenuBar'), 'showInMenuBar', stored(s.showInMenuBar !== undefined ? Boolean(s.showInMenuBar) : Boolean(D.showInMenuBar), Boolean(D.showInMenuBar))),

      about: () => {
        const v = (value) => value ? { value, source: 'detected', detail: '' } : detecting ? { value: '', source: 'detecting', detail: '' } : { value: '', source: 'missing', detail: '' };
        const kiriV = kiri?.version ? v(kiri.version) : detecting ? v('') : { value: '', source: 'missing', detail: kiriReason(t, kiri) };
        const pyV = python?.ok ? v(python.version) : detecting ? v('') : { value: '', source: 'missing', detail: pythonReason(t, python) };
        const rows = [
          [t('settings.appVersion'), 'appVersion', app.version, v(app.version)],
          [t('settings.build'), 'build', app.revision, app.revision ? { value: app.revision, source: 'detected', detail: t('settings.src.gitCheckout') } : detecting ? v('') : { value: '', source: 'missing', detail: t('settings.why.noRevision') }],
          ['Electron', 'electron', app.electron, v(app.electron)],
          ['Chromium', 'chrome', app.chrome, v(app.chrome)],
          ['Node.js', 'node', app.node, v(app.node)],
          ['Python', 'python', python?.version, pyV],
          ['Kiri', 'kiri', kiri?.version, kiriV],
          [t('settings.platform'), 'platform', app.platform, v(app.platform)],
        ];
        return `<p class="settings-about-name"><strong>${escape(PRODUCT_NAME)}</strong></p>` +
          `<p class="settings-note">${escape(t('settings.aboutCopy', { product: PRODUCT_NAME }))}</p>` +
          heading(t('settings.updates')) +
          fact(t, t('settings.updateState'), 'updates', t(app.packaged ? 'settings.updatesPackaged' : 'settings.updatesCheckout'), null) +
          heading(t('settings.versions')) +
          rows.map(([label, key, value, eff]) => fact(t, label, key, value, eff)).join('') +
          heading(t('settings.licenses')) +
          `<p class="settings-note">${escape(t('settings.licenseCopy', { product: PRODUCT_NAME }))}</p>`;
      },
    };

    const active = groups.includes(group) ? group : 'appearance';
    const showReset = !['about', 'controllers'].includes(active);
    const sectionActions = active === 'about' ? actionButton(t, 'redetect-all', 'settings.recheckVersions', 'settings.recheckVersions') : '';
    const navGroups = [
      ['settings.nav.workspace', ['appearance', 'language']],
      ['settings.nav.engine', ['runtime', 'registry']],
      ['settings.nav.storage', ['library', 'controllers']],
      ['settings.nav.behavior', ['sandboxes', 'menuBar']],
      ['settings.nav.app', ['about']],
    ];
    return `<div class="settings-layout">
  <nav class="settings-groups" aria-label="${escape(t('settings.groups'))}">
    <div class="settings-nav-intro">
      <span class="settings-nav-kicker">${escape(t('settings.groups'))}</span>
      <p>${escape(t('settings.lede'))}</p>
    </div>
    ${navGroups.map(([label, items]) => `<div class="settings-nav-group">
      <span class="settings-nav-group-label">${escape(t(label))}</span>
      ${items.map(g => `<button type="button" class="settings-nav-item" data-group="${g}" aria-current="${g===active?'page':'false'}">
        <span class="settings-nav-dot" aria-hidden="true"></span><span>${escape(t(`settings.${g}`))}</span><span class="settings-nav-arrow" aria-hidden="true">›</span>
      </button>`).join('')}
    </div>`).join('')}
  </nav>
  <section class="settings-section" aria-busy="${detecting ? 'true' : 'false'}">
    <header class="settings-section-head">
      <div>
        <span class="settings-section-kicker">${escape(t('settings.groups'))} / ${escape(t(`settings.${active}`))}</span>
        <h2>${escape(t(`settings.${active}`))}</h2>
        <p>${escape(t('settings.lede'))}</p>
      </div>
    </header>
    <form data-settings>
      <div class="settings-form-content">${sections[active] ? sections[active]() : ''}</div>
      <div class="settings-actions">
        ${showReset ? `<button type="reset" class="button small ghost" data-reset-group="${active}">${escape(t('settings.resetGroup'))}</button>` : ''}
        ${sectionActions}<span role="status" data-save-status></span>
      </div>
    </form>
  </section>
</div>`;
  }

  return { groups, render, PRODUCT_NAME, idFor };
});
