// Settings view: grouped screens. Pure renderer (UMD); all strings via `t`;
// all configured values escaped. Persistence lives in settings-store.cjs.
(function (root, factory) { const value = factory(root); if (typeof module === 'object' && module.exports) module.exports = value; else root.GCSettingsView = value; })(typeof window !== 'undefined' ? window : globalThis, function (root) {
  const PRODUCT = (root && root.GCProduct) || (typeof require === 'function' ? require('../product.js') : null);
  const PRODUCT_NAME = (PRODUCT && PRODUCT.PRODUCT_NAME) || '';
  const groups = ['appearance', 'language', 'runtime', 'registry', 'library', 'sandboxes', 'controllers', 'menuBar', 'about'];
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  const field = (label, name, value, type = 'text', options) =>
    `<label>${escape(label)}${options
      ? `<select name="${name}">${options.map(([key, text]) => `<option value="${escape(key)}"${String(value)===String(key)?' selected':''}>${escape(text)}</option>`).join('')}</select>`
      : `<input name="${name}" type="${type}" value="${escape(type==='checkbox'?'':value)}"${type==='checkbox'&&value?' checked':''}${type==='number'?' step="any"':''}>`}</label>`;

  function render(settings, t = key => key, group = 'appearance') {
    const s = settings || {};
    const appearance = s.appearance || {};
    const runtime = s.runtime || {};
    const registry = s.registry || {};
    const library = s.library || {};
    const sandboxes = s.sandboxes || {};
    const controllers = s.controllers || {};
    const form = {
      appearance:
        field(t('settings.theme'), 'appearance.theme', appearance.theme || 'system', 'text', [['system',t('settings.themeSystem')],['light',t('settings.themeLight')],['dark',t('settings.themeDark')]]) +
        field(t('settings.accent'), 'appearance.accent', appearance.accent || 'blue') +
        field(t('settings.density'), 'appearance.density', appearance.density || 'comfortable', 'text', [['comfortable',t('settings.densityComfortable')],['compact',t('settings.densityCompact')]]) +
        `<label>${escape(t('settings.reducedMotion'))}<input name="appearance.reducedMotion" type="checkbox"${appearance.reducedMotion?' checked':''}></label>`,
      language: field(t('settings.language'), 'language', s.language || 'en', 'text', [['en',t('settings.langEn')],['es',t('settings.langEs')]]),
      runtime:
        field(t('settings.kiriPath'), 'runtime.kiriPath', runtime.kiriPath) +
        `<label>${escape(t('settings.kiriVersion'))}<output data-kiri-version>${escape(runtime.kiriVersion || '')}</output></label>` +
        field(t('settings.socket'), 'runtime.socket', runtime.socket) +
        field(t('settings.pythonPath'), 'runtime.pythonPath', runtime.pythonPath) +
        `<button type="button" data-action="redetect-python">${escape(t('settings.redetect'))}</button>` +
        `<button type="button" data-action="redetect-kiri">${escape(t('settings.redetect'))}</button>` +
        field(t('settings.defaultCpus'), 'runtime.defaultCpus', runtime.defaultCpus ?? 2, 'number') +
        field(t('settings.defaultMemory'), 'runtime.defaultMemory', runtime.defaultMemory ?? '512MiB') +
        field(t('settings.portRange'), 'runtime.portStart', runtime.portStart ?? 8080, 'number') +
        field(t('settings.portEnd'), 'runtime.portEnd', runtime.portEnd ?? 8180, 'number'),
      registry:
        field(t('settings.registryUrl'), 'registry.url', registry.url) +
        field(t('settings.pinnedVersion'), 'registry.pinnedVersion', registry.pinnedVersion) +
        field(t('settings.cacheSize'), 'registry.cacheSizeMb', registry.cacheSizeMb ?? 512, 'number') +
        `<button type="button" data-action="clear-cache">${escape(t('settings.clearCache'))}</button>` +
        `<label>${escape(t('settings.offline'))}<input name="registry.offline" type="checkbox"${registry.offline?' checked':''}></label>`,
      library:
        field(t('settings.dataFolder'), 'library.dataFolder', library.dataFolder) +
        `<button type="button" data-action="open-folder">${escape(t('settings.openInFinder'))}</button>`,
      sandboxes:
        field(t('settings.restart'), 'sandboxes.restart', sandboxes.restart || 'never', 'text', [['never',t('settings.restartNever')],['onLaunch',t('settings.restartOnLaunch')],['always',t('settings.restartAlways')]]) +
        `<label>${escape(t('settings.confirmDown'))}<input name="sandboxes.confirmDown" type="checkbox"${sandboxes.confirmDown!==false?' checked':''}></label>` +
        `<label>${escape(t('settings.keepData'))}<input name="sandboxes.keepData" type="checkbox"${sandboxes.keepData!==false?' checked':''}></label>`,
      controllers:
        `<p>${escape(t('settings.controllerDefaults'))}</p>` +
        (Object.entries(controllers.defaults || {}).map(([key, value]) => field(escape(key), `controllers.defaults.${key}`, value)).join('') || `<p>${escape(t('settings.noControllers'))}</p>`),
      menuBar: `<label>${escape(t('settings.showInMenuBar'))}<input name="showInMenuBar" type="checkbox"${s.showInMenuBar?' checked':''}></label>`,
      about:
        `<p><strong>${escape(PRODUCT_NAME)}</strong></p>` +
        `<p>${escape(t('settings.aboutCopy', { product: PRODUCT_NAME }))}</p>` +
        `<p>${escape(t('settings.versions'))}</p><p>${escape(t('settings.licenses'))}</p>`,
    };
    const active = groups.includes(group) ? group : 'appearance';
    const showReset = !['about', 'controllers', 'menuBar'].includes(active) || active === 'menuBar';
    return `<div class="settings-layout">
  <nav class="settings-groups" aria-label="${escape(t('settings.groups'))}">${groups.map(g => `<button type="button" data-group="${g}" aria-current="${g===active?'page':'false'}">${escape(t(`settings.${g}`))}</button>`).join('')}</nav>
  <section class="settings-section"><h2>${escape(t(`settings.${active}`))}</h2><form data-settings>
    ${form[active] || ''}
    <div class="settings-actions">${showReset ? `<button type="reset" data-reset-group="${active}">${escape(t('settings.resetGroup'))}</button>` : ''}<span role="status" data-save-status></span></div>
  </form></section>
</div>`;
  }

  return { groups, render, PRODUCT_NAME };
});
