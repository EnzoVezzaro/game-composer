// Registry / marketplace view: grid + chips + search + detail. Pure (UMD).
// Every registry-provided string is escaped; every label goes through `t`.
(function (root, factory) { const value = factory(); if (typeof module === 'object' && module.exports) module.exports = value; else root.GCRegistryView = value; })(typeof window !== 'undefined' ? window : globalThis, function () {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const KINDS = ['template', 'console', 'game', 'controller'];

  function filter(entries, { kind = '', consoleId = '', query = '' } = {}) {
    const q = String(query || '').toLowerCase();
    return (entries || []).filter(e =>
      (!kind || e.kind === kind) &&
      (!consoleId || (e.consoles || []).includes(consoleId) || (e.platform || '') === consoleId) &&
      (!q || `${e.name || ''} ${e.publisher || ''} ${e.description || ''}`.toLowerCase().includes(q)));
  }

  // kind filter chips + console filter + search input (labels localized)
  function chips(activeKind = '', activeConsole = '', consoles = [], t = k => k) {
    const kinds = ['', ...KINDS].map(k =>
      `<button type="button" class="chip" data-kind="${esc(k)}" aria-pressed="${k === activeKind}">${esc(k ? t(`kind.${k}`) : t('kind.all'))}</button>`).join('');
    const cons = ['', ...consoles].map(c =>
      `<button type="button" class="chip" data-console="${esc(c)}" aria-pressed="${c === activeConsole}">${esc(c || t('kind.all'))}</button>`).join('');
    return `<div class="registry-controls" role="group" aria-label="${esc(t('registry.filters'))}">${kinds}${cons}<input type="search" data-query placeholder="${esc(t('registry.search'))}" aria-label="${esc(t('registry.search'))}"></div>`;
  }

  function cards(entries, t = k => k) {
    const list = entries || [];
    if (!list.length) return `<p data-empty="registry">${esc(t('empty.registry'))}</p>`;
    return list.map(e => `<article data-kind="${esc(e.kind)}" data-id="${esc(e.id)}">
  <h2>${esc(e.name)}</h2>
  <p>${esc(e.publisher || '')} · ${esc(e.version || '')} · ${esc(e.license || '')}</p>
  <p class="registry-badges">${e.verified ? `<span class="pill" data-verified>${esc(t('registry.verified'))}</span>` : ''}${e.kind ? `<span class="pill">${esc(t(`kind.${e.kind}`))}</span>` : ''}</p>
  <button type="button" data-action="detail" data-id="${esc(e.id)}">${esc(t('registry.details'))}</button>
</article>`).join('');
  }

  function detail(entry, t = k => k) {
    const e = entry || {};
    return `<article class="registry-detail">
  <h1>${esc(e.name)}</h1>
  <p>${esc(e.description || '')}</p>
  <p>${esc(e.publisher || '')} · ${esc(t('registry.version'))} ${esc(e.version || '')} · ${esc(e.license || '')}</p>
  ${e.verified ? `<p data-verified>${esc(t('registry.verified'))}</p>` : ''}
  <p><a href="${esc(e.sourceUrl || '#')}" rel="noreferrer noopener">${esc(t('registry.source'))}</a></p>
  <button type="button" data-action="add" data-id="${esc(e.id)}">${esc(t('registry.add'))}</button>
  <button type="button" class="primary" data-action="use" data-id="${esc(e.id)}">${esc(t('registry.use'))}</button>
</article>`;
  }

  return { KINDS, filter, chips, cards, detail };
});
