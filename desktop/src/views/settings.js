// Settings view: grouped screens. Pure renderer (UMD); all strings via `t`;
// all configured values escaped. Persistence lives in settings-store.cjs.
//
// Every field shows its *effective* value: the stored override when there is
// one, otherwise what the app detected (main process, `settings:effective`)
// or the schema default. A tag under each field says which, so a known value
// never looks blank and an unknown one says why.
//
// Layout (ported from preserve/wip-settings-20261128): grouped sub-navigation
// with icon tiles and one-line descriptions, a 'Workspace preferences' header,
// cards per topic and radio choice groups for theme, accent, density, language
// and restart policy. The Controllers body stays exactly as main renders it.
(function (root, factory) { const value = factory(root); if (typeof module === 'object' && module.exports) module.exports = value; else root.GCSettingsView = value; })(typeof window !== 'undefined' ? window : globalThis, function (root) {
  const PRODUCT = (root && root.GCProduct) || (typeof require === 'function' ? require('../product.js') : null);
  const SCHEMA = (root && root.GCSettingsSchema) || (typeof require === 'function' ? require('../settings-schema.js') : null);
  const PRODUCT_NAME = (PRODUCT && PRODUCT.PRODUCT_NAME) || '';
  const DEFAULTS = (SCHEMA && SCHEMA.defaults) || {};
  const groups = ['appearance', 'language', 'runtime', 'registry', 'library', 'sandboxes', 'controllers', 'menuBar', 'about'];
  // Small monochrome rail-style glyphs for the settings sub-navigation.
  const GROUP_ICONS = {
    appearance: 'icon-heart', language: 'icon-globe', runtime: 'icon-gear', registry: 'icon-search',
    library: 'icon-book', sandboxes: 'icon-cube', controllers: 'icon-play', menuBar: 'icon-gear', about: 'icon-heart',
  };
  const NAV_GROUPS = [
    { key: 'personalize', items: ['appearance', 'language'] },
    { key: 'runtimeGroup', items: ['runtime', 'sandboxes', 'controllers'] },
    { key: 'dataGroup', items: ['registry', 'library'] },
    { key: 'appGroup', items: ['menuBar', 'about'] },
  ];
  const ACCENTS = ['lime', 'mint', 'blue', 'amber'];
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

  function row(t, label, name, control, eff, actions = '', note = '') {
    return `<div class="settings-row" data-setting="${escape(name)}">` +
      `<div class="settings-row-label"><label for="${idFor(name)}">${escape(label)}</label>${note ? `<small class="settings-row-note">${escape(note)}</small>` : ''}</div>` +
      `<div class="settings-control"><div class="settings-inline">${control}${actions}</div>${eff ? tag(t, eff) : ''}</div></div>`;
  }
  function input(t, label, name, eff, { type = 'text', actions = '', placeholder = '', note = '' } = {}) {
    const control = `<input id="${idFor(name)}" name="${name}" type="${type}" value="${escape(eff.value)}"${type === 'number' ? ' step="any"' : ''}${placeholder ? ` placeholder="${escape(placeholder)}"` : ''} spellcheck="false">`;
    return row(t, label, name, control, eff, actions, note);
  }
  function select(t, label, name, eff, options, actions = '') {
    const control = `<select id="${idFor(name)}" name="${name}">${options.map(([key, text]) => `<option value="${escape(key)}"${String(eff.value) === String(key) ? ' selected' : ''}>${escape(text)}</option>`).join('')}</select>`;
    return row(t, label, name, control, eff, actions);
  }
  function toggle(t, label, name, eff, note = '') {
    const control = `<input id="${idFor(name)}" class="switch" name="${name}" type="checkbox" role="switch"${eff.value ? ' checked' : ''}>`;
    return row(t, label, name, control, eff, '', note);
  }
  function fact(t, label, key, value, eff, actions = '') {
    return `<div class="settings-row settings-fact" data-fact="${escape(key)}"><span class="settings-label">${escape(label)}</span>` +
      `<div class="settings-control"><div class="settings-inline"><output ${key === 'kiriVersion' ? 'data-kiri-version ' : ''}data-value="${escape(key)}">${escape(value || '—')}</output>${actions}</div>${eff ? tag(t, eff) : ''}</div></div>`;
  }
  const heading = text => `<h3 class="settings-subhead">${escape(text)}</h3>`;
  const intro = (t, key) => `<p class="settings-section-intro">${escape(t(key))}</p>`;
  function card(title, description, content, extraClass = '') {
    return `<section class="settings-card ${escape(extraClass)}"><header class="settings-card-head"><div><h3>${escape(title)}</h3>` +
      `${description ? `<p>${escape(description)}</p>` : ''}</div></header><div class="settings-card-body">${content}</div></section>`;
  }
  // Radio choice cards. State is never colour alone: the checked card gets a
  // check badge and a heavier border, and the radio itself stays in the a11y tree.
  function choiceGroup(t, label, name, eff, options, style = '') {
    const items = options.map((option) => {
      const checked = String(eff.value) === String(option.value);
      const preview = option.preview ? `<span class="theme-preview" data-theme-preview="${escape(option.preview)}" aria-hidden="true"><i></i><b></b><em></em></span>` : '';
      const swatch = option.accent ? `<span class="accent-swatch" data-accent-swatch="${escape(option.accent)}" aria-hidden="true"></span>` : '';
      return `<label class="settings-choice ${escape(style)}" data-selected="${checked}">` +
        `<input id="${idFor(`${name}-${option.value}`)}" type="radio" name="${escape(name)}" value="${escape(option.value)}"${checked ? ' checked' : ''}>` +
        `${preview}${swatch}<span class="settings-choice-copy"><strong>${escape(option.label)}</strong>${option.description ? `<small>${escape(option.description)}</small>` : ''}</span>` +
        `${checked ? '<span class="settings-choice-check" aria-hidden="true">✓</span>' : ''}</label>`;
    }).join('');
    return `<fieldset class="settings-choice-field" data-setting="${escape(name)}"><legend>${escape(label)}</legend>` +
      `<div class="settings-choice-grid ${escape(style)}">${items}</div>${tag(t, eff)}</fieldset>`;
  }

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

  // ---------- controllers & input ----------

  // Library holds the controller profiles; this section holds one default per
  // platform, which Create preselects (input-defaults.js pickController).
  const INPUT = (root && root.GCInputDefaults) || (typeof require === 'function' ? require('../input-defaults.js') : null);
  const HARDWARE = (root && root.GCHardwareArt) || (typeof require === 'function' ? require('../hardware-art.js') : null);

  function platformIcon(platform) {
    if (!HARDWARE) return '';
    return `<span class="input-platform-icon" aria-hidden="true">${HARDWARE.consoleSvg({ platform })}</span>`;
  }

  function controllerOption(option, selected, t) {
    const from = option.source === 'library' ? t('settings.input.fromLibrary') : t('settings.input.fromRegistry');
    return `<option value="${escape(option.id)}"${selected ? ' selected' : ''}>${escape(option.name)} · ${escape(from)}</option>`;
  }

  function platformRow(t, row, defaults) {
    const name = `controllers.defaults.${row.platform}`;
    const options = row.options || [];
    row = { ...row, options };
    const eff = INPUT.resolveDefault(row, defaults);
    const chosen = row.options.find((option) => option.id === eff.id);
    const groupOf = (source) => row.options.filter((option) => option.source === source);
    const optgroup = (source, labelKey) => {
      const items = groupOf(source);
      return items.length ? `<optgroup label="${escape(t(labelKey))}">${items.map((option) => controllerOption(option, option.id === eff.id, t)).join('')}</optgroup>` : '';
    };
    const control = row.options.length
      ? `<select id="${idFor(name)}" name="${escape(name)}">${optgroup('library', 'settings.input.libraryGroup')}${optgroup('registry', 'settings.input.registryGroup')}</select>`
      : `<output data-value="${escape(name)}">—</output>`;
    const isSaved = eff.source === 'saved';
    const reset = `<button type="button" class="button small ghost" data-action="reset-controller" data-platform="${escape(row.platform)}" aria-label="${escape(t('settings.input.resetFor', { platform: row.name }))}"${isSaved || eff.stale ? '' : ' disabled'}>${escape(t('settings.input.reset'))}</button>`;
    const from = chosen ? (chosen.source === 'library' ? t('settings.input.fromLibrary') : t('settings.input.fromRegistry')) : '';
    const source = !row.options.length ? 'missing' : isSaved ? 'override' : 'default';
    const text = !row.options.length ? t('settings.input.noController')
      : `${t(isSaved ? 'settings.input.yourChoice' : 'settings.input.suggested')} · ${from}`;
    const stale = eff.stale ? ` · ${t('settings.input.stale', { id: eff.stale })}` : '';
    const consoles = (row.consoles || []).length ? `<small class="settings-note input-consoles">${escape(t('settings.input.consoles', { list: row.consoles.map((item) => item.name).join(', ') }))}</small>` : '';
    return `<div class="settings-row input-platform" data-setting="${escape(name)}" data-platform="${escape(row.platform)}">` +
      `<label for="${idFor(name)}">${platformIcon(row.platform)}<span>${escape(row.name)}</span></label>` +
      `<div class="settings-control"><div class="settings-inline">${control}${reset}</div>` +
      `<small class="settings-source" data-source="${source}">${escape(text + stale)}</small>${consoles}</div></div>`;
  }

  function testPanel(t, rows, defaults) {
    const usable = rows.filter((row) => (row.options || []).length);
    if (!usable.length) return '';
    const options = usable.map((row, index) => {
      const eff = INPUT.resolveDefault(row, defaults);
      const pad = row.options.find((option) => option.id === eff.id);
      return `<option value="${escape(row.platform)}"${index === 0 ? ' selected' : ''}>${escape(`${row.name} · ${pad ? pad.name : ''}`)}</option>`;
    }).join('');
    return heading(t('settings.input.testHeading')) +
      `<div class="input-test" data-input-test>` +
      `<p class="settings-note">${escape(t('settings.input.testLede'))}</p>` +
      `<div class="settings-row"><label for="setting-input-test-platform">${escape(t('settings.input.testProfile'))}</label>` +
      `<div class="settings-control"><div class="settings-inline"><select id="setting-input-test-platform" data-input-test-platform>${options}</select></div></div></div>` +
      `<div class="settings-row settings-fact"><span class="settings-label">${escape(t('settings.input.gamepads'))}</span>` +
      `<div class="settings-control"><output data-input-gamepads>${escape(t('settings.input.noGamepad'))}</output></div></div>` +
      `<div class="settings-row settings-fact"><span class="settings-label">${escape(t('settings.input.lastPress'))}</span>` +
      `<div class="settings-control"><output data-input-last aria-live="polite">${escape(t('settings.input.pressSomething'))}</output></div></div>` +
      `<details class="input-model" data-input-model><summary>${escape(t('settings.input.model'))}</summary>` +
      `<p class="settings-note">${escape(t('settings.input.modelNote'))}</p>` +
      `<p class="settings-note" data-input-model-fallback hidden>${escape(t('settings.input.modelUnavailable'))}</p></details>` +
      `<table class="input-map" data-input-map><caption>${escape(t('settings.input.mapCaption'))}</caption>` +
      `<thead><tr><th scope="col">${escape(t('settings.input.colControl'))}</th><th scope="col">${escape(t('settings.input.colGamepad'))}</th><th scope="col">${escape(t('settings.input.colKeyboard'))}</th></tr></thead><tbody></tbody></table>` +
      `</div>`;
  }

  function controllersSection(t, stored, info) {
    const defaults = stored?.defaults || {};
    const lede = `<p class="settings-note">${escape(t('settings.input.lede'))}</p>` +
      `<p class="settings-note input-library-link">${escape(t('settings.input.libraryNote'))} ` +
      `<button type="button" class="button small" data-action="open-library-controllers">${escape(t('settings.input.openLibrary'))}</button></p>`;
    const rows = Array.isArray(info?.platforms) ? info.platforms : [];
    if (!rows.length || !INPUT) {
      const why = info?.error ? t('settings.why.registryUnavailable', { detail: info.error }) : info ? t('settings.input.noPlatforms') : t('settings.src.detecting');
      return lede + `<p class="settings-note" data-source="${info ? 'missing' : 'detecting'}">${escape(why)}</p>`;
    }
    const phone = heading(t('settings.input.phoneHeading')) + `<p class="settings-note" data-input-phone>${escape(t('settings.input.phoneCopy'))}</p>`;
    return lede + heading(t('settings.input.defaultsHeading')) + rows.map((row) => platformRow(t, row, defaults)).join('') +
      testPanel(t, rows, defaults) + phone;
  }

  // Repository links (item 3): plain anchors; the main window's open handler
  // hands only the allowlisted URLs (external-links.cjs) to the system browser.
  const REPO_URL = 'https://github.com/EnzoVezzaro/game-composer';
  const REPO_LINKS = Object.freeze({ repo: REPO_URL, issues: `${REPO_URL}/issues`, releases: `${REPO_URL}/releases` });
  function externalLink(t, key, labelKey) {
    const label = t(labelKey);
    return `<a class="settings-link" href="${escape(REPO_LINKS[key])}" target="_blank" rel="noreferrer noopener" data-external-link="${escape(key)}" aria-label="${escape(t('settings.links.opensBrowser', { label }))}">${escape(label)}</a>`;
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
      appearance: () => {
        const theme = choiceGroup(t, t('settings.theme'), 'appearance.theme', stored(appearance.theme, D.appearance?.theme ?? 'system'), [
          { value: 'system', label: t('settings.themeSystem'), description: t('settings.themeSystemDesc'), preview: 'system' },
          { value: 'dark', label: t('settings.themeDark'), description: t('settings.themeDarkDesc'), preview: 'dark' },
          { value: 'light', label: t('settings.themeLight'), description: t('settings.themeLightDesc'), preview: 'light' },
        ], 'theme-choices');
        const accentValue = ACCENTS.includes(appearance.accent) ? appearance.accent : (D.appearance?.accent ?? 'lime');
        const accent = choiceGroup(t, t('settings.accent'), 'appearance.accent', stored(accentValue, D.appearance?.accent ?? 'lime'),
          ACCENTS.map((value) => ({ value, label: t(`settings.accent${value[0].toUpperCase()}${value.slice(1)}`), accent: value })), 'accent-choices');
        const density = choiceGroup(t, t('settings.density'), 'appearance.density', stored(appearance.density, D.appearance?.density ?? 'comfortable'), [
          { value: 'comfortable', label: t('settings.densityComfortable'), description: t('settings.densityComfortableDesc') },
          { value: 'compact', label: t('settings.densityCompact'), description: t('settings.densityCompactDesc') },
        ], 'density-choices');
        return intro(t, 'settings.desc.appearance') +
          card(t('settings.visualTheme'), t('settings.visualThemeDesc'), theme + accent, 'settings-card-preferences') +
          card(t('settings.layoutPreferences'), t('settings.layoutPreferencesDesc'), density +
            toggle(t, t('settings.reducedMotion'), 'appearance.reducedMotion', stored(Boolean(appearance.reducedMotion), Boolean(D.appearance?.reducedMotion)), t('settings.reducedMotionDesc')), 'settings-card-preferences');
      },

      language: () => intro(t, 'settings.desc.language') + card(t('settings.language'), t('settings.languageDesc'),
        choiceGroup(t, t('settings.language'), 'language', stored(s.language, D.language ?? 'en'), [
          { value: 'en', label: t('settings.langEn'), description: t('settings.langEnDesc') },
          { value: 'es', label: t('settings.langEs'), description: t('settings.langEsDesc') },
        ], 'language-choices'), 'settings-card-preferences'),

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
        return intro(t, 'settings.desc.runtime') +
          card(t('settings.kiriHeading'), t('settings.kiriHeadingDesc'),
            input(t, t('settings.kiriPath'), 'runtime.kiriPath', kiriPath, { actions: redetectKiri }) +
            fact(t, t('settings.kiriVersion'), 'kiriVersion', kiriVersion.value, kiriVersion) +
            input(t, t('settings.socket'), 'runtime.socket', socket), 'settings-card-compact') +
          card(t('settings.pythonHeading'), t('settings.pythonHeadingDesc'),
            input(t, t('settings.pythonPath'), 'runtime.pythonPath', pythonPath, { actions: redetectPython }) +
            fact(t, t('settings.pythonVersion'), 'pythonVersion', pythonVersion.value, pythonVersion), 'settings-card-compact') +
          card(t('settings.sandboxDefaults'), t('settings.sandboxDefaultsDesc'),
            input(t, t('settings.defaultCpus'), 'runtime.defaultCpus', stored(runtime.defaultCpus, D.runtime?.defaultCpus ?? 2), { type: 'number' }) +
            input(t, t('settings.defaultMemory'), 'runtime.defaultMemory', stored(runtime.defaultMemory, D.runtime?.defaultMemory ?? '512MiB')) +
            input(t, t('settings.portRange'), 'runtime.portStart', stored(runtime.portStart, D.runtime?.portStart ?? 8080), { type: 'number' }) +
            input(t, t('settings.portEnd'), 'runtime.portEnd', stored(runtime.portEnd, D.runtime?.portEnd ?? 8180), { type: 'number' }), 'settings-card-compact');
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
        return intro(t, 'settings.desc.registry') +
          card(t('settings.registryStatus'), t('settings.registryStatusDesc'),
            fact(t, t('settings.registryStatus'), 'registryStatus', statusText, statusEff, actionButton(t, 'refresh-registry', 'settings.refresh', 'settings.refreshRegistry')), 'settings-card-status') +
          card(t('settings.registrySource'), t('settings.registrySourceDesc'),
            input(t, t('settings.registryUrl'), 'registry.url', url) +
            input(t, t('settings.pinnedVersion'), 'registry.pinnedVersion', pinned), 'settings-card-compact') +
          card(t('settings.registryCache'), t('settings.registryCacheDesc'),
            input(t, t('settings.cacheSize'), 'registry.cacheSizeMb', stored(registry.cacheSizeMb, D.registry?.cacheSizeMb ?? 512), { type: 'number' }) +
            fact(t, t('settings.cacheFolder'), 'cacheFolder', cacheDir.value, cacheDir,
              actionButton(t, 'clear-cache', 'settings.clearCache', 'settings.clearCacheLabel', ' disabled aria-describedby="clear-cache-why"')) +
            `<p class="settings-note" id="clear-cache-why">${escape(t('settings.cacheUnavailable'))}</p>` +
            toggle(t, t('settings.offline'), 'registry.offline', stored(Boolean(registry.offline), Boolean(D.registry?.offline)), t('settings.offlineDesc')), 'settings-card-compact');
      },

      library: () => {
        const lib = detected?.library || {};
        const folder = detectedOr(library.dataFolder, lib.dataFolder, { detecting, where: t('settings.src.platformFolder'), reason: factsReason(t, lib) });
        return intro(t, 'settings.desc.library') + card(t('settings.dataFolder'), t('settings.dataFolderDesc'),
          input(t, t('settings.dataFolder'), 'library.dataFolder', folder, {
            actions: actionButton(t, 'open-folder', 'settings.openInFinder', 'settings.openFolderLabel', folder.value ? '' : ' disabled'),
          }) + `<p class="settings-note">${escape(t('settings.localOnlyNote'))}</p>`, 'settings-card-compact');
      },

      sandboxes: () => intro(t, 'settings.desc.sandboxes') +
        card(t('settings.restartPolicy'), t('settings.restartPolicyDesc'),
          choiceGroup(t, t('settings.restart'), 'sandboxes.restart', stored(sandboxes.restart, D.sandboxes?.restart ?? 'never'), [
            { value: 'never', label: t('settings.restartNever'), description: t('settings.restartNeverDesc') },
            { value: 'onLaunch', label: t('settings.restartOnLaunch'), description: t('settings.restartOnLaunchDesc') },
            { value: 'always', label: t('settings.restartAlways'), description: t('settings.restartAlwaysDesc') },
          ], 'restart-choices'), 'settings-card-preferences') +
        card(t('settings.sandboxSafety'), t('settings.sandboxSafetyDesc'),
          toggle(t, t('settings.confirmDown'), 'sandboxes.confirmDown', stored(sandboxes.confirmDown !== false, D.sandboxes?.confirmDown !== false), t('settings.confirmDownDesc')) +
          toggle(t, t('settings.keepData'), 'sandboxes.keepData', stored(sandboxes.keepData !== false, D.sandboxes?.keepData !== false), t('settings.keepDataDesc')), 'settings-card-compact'),

      controllers: () => controllersSection(t, controllers, ctx.controllers),

      menuBar: () => intro(t, 'settings.desc.menuBar') + card(t('settings.menuBar'), t('settings.menuBarDesc'),
        toggle(t, t('settings.showInMenuBar'), 'showInMenuBar', stored(s.showInMenuBar !== undefined ? Boolean(s.showInMenuBar) : Boolean(D.showInMenuBar), Boolean(D.showInMenuBar)), t('settings.menuBarFeatureDesc')), 'settings-card-preferences'),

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
          `<p class="settings-note settings-links">${externalLink(t, 'releases', 'settings.links.releasesUpdates')}</p>` +
          heading(t('settings.links.heading')) +
          `<p class="settings-note">${escape(t('settings.links.copy'))}</p>` +
          `<ul class="settings-links" data-repo-links>${['repo', 'issues', 'releases'].map((key) => `<li>${externalLink(t, key, `settings.links.${key}`)}</li>`).join('')}</ul>` +
          heading(t('settings.versions')) +
          rows.map(([label, key, value, eff]) => fact(t, label, key, value, eff)).join('') +
          heading(t('settings.licenses')) +
          `<p class="settings-note">${escape(t('settings.licenseCopy', { product: PRODUCT_NAME }))}</p>`;
      },
    };

    const active = groups.includes(group) ? group : 'appearance';
    const showReset = active !== 'about';
    const sectionActions = active === 'about' ? actionButton(t, 'redetect-all', 'settings.recheckVersions', 'settings.recheckVersions') : '';
    return `<div class="settings-layout">
  <nav class="settings-groups" aria-label="${escape(t('settings.groups'))}">${NAV_GROUPS.map(category => `<div class="settings-nav-group"><p>${escape(t(`settings.nav.${category.key}`))}</p>${category.items.map(g => `<button type="button" data-group="${g}" aria-current="${g===active?'page':'false'}"><span class="settings-nav-mark" aria-hidden="true"><span class="icon ${GROUP_ICONS[g] || 'icon-gear'}"></span></span><span class="settings-nav-copy"><strong>${escape(t(`settings.${g}`))}</strong><small>${escape(t(`settings.navDesc.${g}`))}</small></span>${g===active ? '<span class="settings-nav-current" aria-hidden="true">›</span>' : ''}</button>`).join('')}</div>`).join('')}</nav>
  <section class="settings-section" data-group="${escape(active)}" aria-busy="${detecting ? 'true' : 'false'}"><header class="settings-content-head"><div><span class="settings-content-kicker">${escape(t('settings.kicker'))}</span><h2>${escape(t(`settings.${active}`))}</h2></div><span class="settings-saved-indicator">${escape(t('settings.autoSave'))}</span></header>
    <form data-settings>
    ${sections[active] ? sections[active]() : ''}
    <div class="settings-actions">${showReset ? `<button type="reset" class="button small ghost" data-reset-group="${active}">${escape(t('settings.resetGroup'))}</button>` : ''}${sectionActions}<span role="status" data-save-status></span></div>
  </form></section>
</div>`;
  }

  return { groups, render, PRODUCT_NAME, idFor, REPO_LINKS };
});
