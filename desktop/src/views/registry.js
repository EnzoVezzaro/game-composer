// Registry / marketplace view: grid + chips + search + detail. Pure (UMD).
// Every registry-provided string is escaped; every label goes through `t`.
(function (root, factory) { const value = factory(); if (typeof module === 'object' && module.exports) module.exports = value; else root.GCRegistryView = value; })(typeof window !== 'undefined' ? window : globalThis, function () {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const KINDS = ['template', 'console', 'game', 'controller'];

  // Platforms an entry covers: `platform` (consoles, games), `consoles` on a
  // template (those are platform ids), every `defaultMapping` key on a
  // controller. Same rule as the Python `entry_platforms` and the SDK.
  function platformsOf(e) {
    const found = new Set();
    if (e && typeof e.platform === 'string' && e.platform) found.add(e.platform.toLowerCase());
    if (e?.kind === 'template') for (const c of e.consoles || []) found.add(String(c).toLowerCase());
    if (e?.defaultMapping && typeof e.defaultMapping === 'object') for (const k of Object.keys(e.defaultMapping)) found.add(k.toLowerCase());
    return [...found].sort();
  }

  // Platforms that have at least one console, game or template (controllers
  // map many platforms nobody can run yet, so they do not add options).
  function platforms(entries) {
    const found = new Set();
    for (const e of entries || []) if (e && e.kind !== 'controller') for (const p of platformsOf(e)) found.add(p);
    return [...found].sort();
  }

  function filter(entries, { kind = '', consoleId = '', platform = '', query = '' } = {}) {
    const q = String(query || '').toLowerCase();
    const want = String(platform || '').toLowerCase();
    return (entries || []).filter(e =>
      (!kind || e.kind === kind) &&
      (!consoleId || (e.consoles || []).includes(consoleId) || (e.platform || '') === consoleId) &&
      (!want || platformsOf(e).includes(want)) &&
      (!q || [e.id, e.name, e.publisher, e.description, e.model, e.core, ...platformsOf(e), ...(e.tags || [])]
        .map(v => String(v ?? '')).join(' ').toLowerCase().includes(q)));
  }

  // Options for the "Compatible console" filter: each platform (any console),
  // then every console entry by its catalog name. Values stay the ids `filter` matches.
  function consoleOptions(entries, platformName = (id) => String(id).toUpperCase(), t = k => k) {
    const list = entries || [];
    const platforms = [...new Set(list.flatMap((e) => [e.platform]).filter(Boolean))]
      .map((id) => ({ value: id, text: `${platformName(id)} · ${t('discover.anyConsole')}` }))
      .sort((a, b) => a.text.localeCompare(b.text));
    const consoles = list.filter((e) => e.kind === 'console' && e.id)
      .map((e) => ({ value: e.id, text: String(e.name || e.id) }))
      .sort((a, b) => a.text.localeCompare(b.text));
    return [...platforms, ...consoles];
  }

  const hasRuntimeSource = e => e.kind === 'game' || e.kind === 'console';

  // kind filter chips + console filter + search input (labels localized)
  function chips(activeKind = '', activeConsole = '', consoles = [], t = k => k) {
    const kinds = ['', ...KINDS].map(k =>
      `<button type="button" class="chip" data-kind="${esc(k)}" aria-pressed="${k === activeKind}">${esc(k ? t(`kind.${k}`) : t('kind.all'))}</button>`).join('');
    const cons = ['', ...consoles].map(c =>
      `<button type="button" class="chip" data-console="${esc(c)}" aria-pressed="${c === activeConsole}">${esc(c || t('kind.all'))}</button>`).join('');
    return `<div class="registry-controls" role="group" aria-label="${esc(t('registry.filters'))}">${kinds}${cons}<input type="search" data-query placeholder="${esc(t('registry.search'))}" aria-label="${esc(t('registry.search'))}"></div>`;
  }

  // `coverFor(entry)` may return an image URL (the shell passes a local
  // procedural pixel cover); without it the card has no cover band.
  const cover = (e, t, coverFor) => {
    const src = typeof coverFor === 'function' ? coverFor(e) : '';
    if (!src) return '';
    return `<div class="cover"><img src="${esc(src)}" alt="" aria-hidden="true">${e.kind ? `<span class="kind-tag">${esc(t(`kindOne.${e.kind}`))}</span>` : ''}</div>`;
  };

  function cards(entries, t = k => k, coverFor = null) {
    const list = entries || [];
    if (!list.length) return `<p data-empty="registry">${esc(t('empty.registry'))}</p>`;
    return list.map(e => `<article data-kind="${esc(e.kind)}" data-id="${esc(e.id)}">
  ${cover(e, t, coverFor)}<h2>${esc(e.name)}</h2>
  <p>${esc(e.publisher || '')} · ${esc(e.version || '')} · ${esc(e.license || '')}</p>
  <p class="registry-badges">${e.verified && !hasRuntimeSource(e) ? `<span class="pill" data-verified>${esc(t('registry.verified'))}</span>` : ''}${e.kind ? `<span class="pill">${esc(t(`kind.${e.kind}`))}</span>` : ''}</p>
  <button type="button" data-action="detail" data-id="${esc(e.id)}">${esc(t('registry.details'))}</button>
</article>`).join('');
  }

  function detail(entry, t = k => k, coverFor = null) {
    const e = entry || {};
    return `<article class="registry-detail">
  ${cover(e, t, coverFor)}
  <h2>${esc(e.name)}</h2>
  <p>${esc(e.description || '')}</p>
  <p>${esc(e.publisher || '')} · ${esc(t('registry.version'))} ${esc(e.version || '')} · ${esc(e.license || '')}</p>
  ${e.verified && !hasRuntimeSource(e) ? `<p data-verified>${esc(t('registry.verified'))}</p>` : ''}
  ${hasRuntimeSource(e) ? `<p class="local-note">${esc(t('registry.runtimeSourceNote'))}</p>` : ''}
  ${e.sourceUrl ? `<p><a href="${esc(e.sourceUrl)}" rel="noreferrer noopener">${esc(t('registry.source'))}</a></p>` : ''}
  ${e.kind === 'template' ? '' : `<button type="button" data-action="add" data-id="${esc(e.id)}">${esc(t('registry.add'))}</button>`}
  <button type="button" class="primary" data-action="use" data-id="${esc(e.id)}">${esc(t('registry.use'))}</button>
</article>`;
  }

  return { KINDS, filter, consoleOptions, chips, cards, detail, platformsOf, platforms };
});
