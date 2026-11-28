// Library view: consoles, games (add file/folder, edit metadata, favorite),
// controllers. Pure (UMD); every user/registry string is escaped; `t` localizes.
(function (root, factory) { const value = factory(); if (typeof module === 'object' && module.exports) module.exports = value; else root.GCLibraryView = value; })(typeof window !== 'undefined' ? window : globalThis, function () {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  // `coverFor(item, kind)` may return a local image URL for the cover band.
  function render(items, kind, t = k => k, coverFor = null) {
    const list = (items && items[kind]) || [];
    if (!list.length) return `<section data-empty="${esc(kind)}"><p>${esc(t('empty.library'))}</p></section>`;
    const cover = (item) => {
      const src = typeof coverFor === 'function' ? coverFor(item, kind) : '';
      return src ? `<div class="cover"><img src="${esc(src)}" alt="" aria-hidden="true"></div>` : '';
    };
    return list.map(item => `<article data-id="${esc(item.id)}">
  ${cover(item)}
  <h2>${esc(item.title || item.name)}</h2>
  <p>${esc(item.consoleId || item.platform || '')}</p>
  ${kind === 'games' ? `<button type="button" aria-pressed="${Boolean(item.favorite)}" data-favorite="${esc(item.id)}">${item.favorite ? '★' : '☆'}</button><button type="button" data-action="edit" data-id="${esc(item.id)}">${esc(t('library.edit'))}</button>` : ''}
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

  return { render, localGameInput };
});
