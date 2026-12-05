// URL-or-path source input shared by the Library add forms and the Create
// wizard. A remote source is an https URL plus its required SHA-256 pin; a
// local source is an absolute path picked with the native file/folder dialog
// (or typed). Pure helpers shape and check the values; `createSourceInput`
// builds the toggle and fields with the shell's DOM helpers. Nothing here
// reads or uploads a file: Python hashes local files and verifies downloads.
(function defineSourceField(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (root) root.GCSourceField = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  const MODES = Object.freeze(['url', 'path']);
  const SHA256 = /^[0-9a-fA-F]{64}$/;

  // Why a URL cannot be used, as an i18n key, or '' when it is fine.
  function urlProblem(value) {
    const text = String(value || '').trim();
    if (!text) return 'source.errorUrl';
    let parsed;
    try { parsed = new URL(text); } catch { return 'source.errorUrl'; }
    if (parsed.protocol !== 'https:') return 'source.errorHttps';
    if (parsed.username || parsed.password) return 'source.errorCredentials';
    return '';
  }

  // Absolute POSIX path, `~/…`, or a Windows drive path. No URLs, no `..`.
  function pathProblem(value) {
    const text = String(value || '').trim();
    if (!text) return 'source.errorPath';
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(text)) return 'source.errorPathUrl';
    if (!(text.startsWith('/') || text.startsWith('~/') || /^[a-zA-Z]:[\\/]/.test(text))) return 'source.errorPathAbsolute';
    if (text.split(/[\\/]/).some((part) => part === '..')) return 'source.errorPathDots';
    return '';
  }

  function validateSource(values, t = (key) => key) {
    const errors = [];
    if (values.mode === 'url') {
      const problem = urlProblem(values.url);
      if (problem) errors.push(t(problem));
      if (!SHA256.test(String(values.sha256 || '').trim())) errors.push(t('source.errorSha'));
    } else {
      const problem = pathProblem(values.path);
      if (problem) errors.push(t(problem));
    }
    return errors;
  }

  // `library.addSource` payload: exactly one of {url, sha256} or {path}.
  function sourcePayload(kind, values) {
    const payload = { kind };
    if (values.mode === 'url') {
      payload.url = String(values.url || '').trim();
      payload.sha256 = String(values.sha256 || '').trim().toLowerCase();
    } else {
      payload.path = String(values.path || '').trim();
    }
    const name = String(values.name || '').trim();
    if (name) payload.name = name;
    if (values.baseId) payload.baseId = values.baseId;
    if (values.consoleId) payload.consoleId = values.consoleId;
    return payload;
  }

  // Short line for a card or a review row: where an item came from.
  function describeSource(item) {
    if (!item) return '';
    if (item.url) return item.url;
    return item.buildPath || item.originalPath || item.path || '';
  }

  // UI: a two-option toggle (URL / Path) with the matching fields.
  // ctx: { node, button, t, desktop }. options: { kind, folder: 'allow'|'only'|'never', mode, values, onChange }.
  function createSourceInput(ctx, options = {}) {
    const { node, button, t, desktop } = ctx;
    const state = { mode: MODES.includes(options.mode) ? options.mode : 'path' };
    const toggle = node('div', { className: 'segmented', role: 'radiogroup', 'aria-label': t('source.form'), dataset: { sourceToggle: options.kind || '' } });
    const url = node('input', { type: 'url', name: 'url', inputmode: 'url', 'aria-label': t('source.url'), placeholder: 'https://', autocomplete: 'off' });
    const sha256 = node('input', { type: 'text', name: 'sha256', 'aria-label': t('source.sha256'), placeholder: t('source.shaHint'), spellcheck: 'false', autocomplete: 'off' });
    const path = node('input', { type: 'text', name: 'source-path', 'aria-label': t('source.path'), placeholder: t('source.pathHint'), spellcheck: 'false' });
    for (const [key, input] of Object.entries({ url, sha256, path })) {
      input.value = options.values?.[key] || '';
    }
    const pick = (folder) => async () => {
      try {
        const picked = await desktop.pickPath({ folder });
        if (picked) { path.value = picked; options.onChange?.(values()); }
      } catch (error) { options.onError?.(error); }
    };
    const pickers = [];
    if (options.folder !== 'only') pickers.push(button(t('source.chooseFile'), pick(false)));
    if (options.folder === 'allow' || options.folder === 'only') pickers.push(button(t('source.chooseFolder'), pick(true)));
    pickers.forEach((item, index) => { item.dataset.action = index === 0 && options.folder !== 'only' ? 'pick-file' : 'pick-folder'; });
    const urlFields = node('div', { className: 'source-fields', dataset: { sourceMode: 'url' } }, [
      node('label', { className: 'field' }, [node('span', { text: t('source.url') }), url, node('small', { text: t('source.urlHint') })]),
      node('label', { className: 'field' }, [node('span', { text: t('source.sha256') }), sha256, node('small', { text: t('source.shaExplain') })]),
    ]);
    const pathFields = node('div', { className: 'source-fields', dataset: { sourceMode: 'path' } }, [
      node('label', { className: 'field' }, [node('span', { text: t('source.path') }),
        node('div', { className: 'file-row' }, [path, ...pickers]), node('small', { text: t('source.pathExplain') })]),
    ]);
    const radios = MODES.map((mode) => {
      const item = node('button', { type: 'button', role: 'radio', className: 'segment', dataset: { mode }, text: t(`source.mode.${mode}`) });
      item.addEventListener('click', () => setMode(mode));
      return item;
    });
    toggle.append(...radios);
    function setMode(mode) {
      state.mode = mode;
      radios.forEach((item) => item.setAttribute('aria-checked', String(item.dataset.mode === mode)));
      urlFields.hidden = mode !== 'url';
      pathFields.hidden = mode !== 'path';
      options.onChange?.(values());
    }
    function values() {
      return { mode: state.mode, url: url.value, sha256: sha256.value, path: path.value };
    }
    [url, sha256, path].forEach((input) => input.addEventListener('change', () => options.onChange?.(values())));
    const element = node('div', { className: 'source-input' }, [toggle, urlFields, pathFields]);
    setMode(state.mode);
    return { element, values, setMode, inputs: { url, sha256, path } };
  }

  return Object.freeze({ MODES, urlProblem, pathProblem, validateSource, sourcePayload, describeSource, createSourceInput });
});
