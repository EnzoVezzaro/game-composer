(function (root, factory) { const value = factory(); if (typeof module === 'object' && module.exports) module.exports = value; else root.GCControllerView = value; })(typeof window !== 'undefined' ? window : globalThis, function () {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function render(svg, mapping, targets) { const safeSvg = String(svg || '').replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '').replace(/\son\w+\s*=\s*(['"]).*?\1/gi, ''); const controls = Object.entries(mapping || {}).map(([button, target]) => `<label>${esc(button)}<select data-button="${esc(button)}">${targets.map(t => `<option${t === target ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`).join(''); return `<div class="controller-layout">${safeSvg}</div><div class="controller-remap">${controls}</div>`; }
  return { render };
});
