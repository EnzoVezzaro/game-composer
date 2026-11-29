// Injected into the renderer by scripts/contrast-audit/run.cjs (after axe-core).
// Defines window.__contrastAudit: axe color-contrast plus computed-style checks
// for the pairs axe does not measure (::selection, ::placeholder, text in
// ::before/::after, focus rings, form-control boundaries, status dots, text
// over images). Read-only: it never changes the DOM.
(function defineContrastAudit(win) {
  'use strict';
  const doc = win.document;

  function parseColor(value) {
    const text = String(value || '').trim();
    let m = text.match(/^rgba?\(([^)]+)\)$/);
    if (m) {
      const parts = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
      return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
    }
    m = text.match(/^color\(srgb\s+([^)]+)\)$/);
    if (m) {
      const parts = m[1].split(/[\s/]+/).filter(Boolean).map(Number);
      return { r: parts[0] * 255, g: parts[1] * 255, b: parts[2] * 255, a: parts.length > 3 ? parts[3] : 1 };
    }
    if (text === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
    return null;
  }
  const blend = (top, bottom) => {
    const a = top.a + bottom.a * (1 - top.a);
    if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
    const mix = (k) => (top[k] * top.a + bottom[k] * bottom.a * (1 - top.a)) / a;
    return { r: mix('r'), g: mix('g'), b: mix('b'), a };
  };
  const channel = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const luminance = (c) => 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
  const ratio = (a, b) => { const x = luminance(a); const y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const hex = (c) => '#' + [c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

  // Effective background behind `el`: composite every ancestor's background
  // colour (and opacity) down to the page. Images/gradients mark it complex.
  function backgroundOf(el) {
    const layers = [];
    let complex = null;
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
      const style = win.getComputedStyle(node);
      if (style.backgroundImage && style.backgroundImage !== 'none' && !complex) complex = `${describe(node)} background-image`;
      if (node.tagName === 'IMG' || node.tagName === 'CANVAS') complex = complex || `${describe(node)} ${node.tagName.toLowerCase()}`;
      const color = parseColor(style.backgroundColor);
      if (color && color.a > 0) layers.push(color);
      if (color && color.a >= 1) break;
    }
    let bg = { r: 255, g: 255, b: 255, a: 1 };
    const rootBg = parseColor(win.getComputedStyle(doc.body).backgroundColor);
    if (rootBg && rootBg.a > 0) bg = blend(rootBg, bg);
    for (let i = layers.length - 1; i >= 0; i -= 1) bg = blend(layers[i], bg);
    return { color: bg, complex };
  }
  function opacityOf(el) {
    let value = 1;
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) value *= Number(win.getComputedStyle(node).opacity || 1);
    return value;
  }
  function describe(el) {
    if (!el || !el.tagName) return '';
    const id = el.id ? `#${el.id}` : '';
    const cls = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.') : '';
    return `${el.tagName.toLowerCase()}${id}${cls}`;
  }
  function visible(el) {
    if (!el || !el.isConnected) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return false;
    const style = win.getComputedStyle(el);
    return style.visibility !== 'hidden' && style.display !== 'none' && !el.closest('[hidden]') && opacityOf(el) > 0.05;
  }
  function isLarge(style) {
    const size = parseFloat(style.fontSize);
    const weight = Number(style.fontWeight) || 400;
    return size >= 24 || (size >= 18.66 && weight >= 700);
  }
  function disabledControl(el) {
    return Boolean(el.closest(':disabled, [aria-disabled="true"]'));
  }

  function textPair(kind, el, fgValue, style, bgOverride) {
    const fg = parseColor(fgValue);
    if (!fg) return null;
    const back = bgOverride || backgroundOf(el);
    const op = opacityOf(el);
    const shown = blend({ ...fg, a: fg.a * op }, back.color);
    const value = ratio(shown, back.color);
    const need = isLarge(style) ? 3 : 4.5;
    return { kind, target: describe(el), text: (el.innerText || el.value || '').trim().slice(0, 40), fg: hex(shown), bg: hex(back.color), ratio: Math.round(value * 100) / 100, need, pass: value >= need, complex: back.complex, disabled: disabledControl(el) };
  }

  function selectionChecks() {
    const out = [];
    const sample = [...doc.querySelectorAll('h1, h2, p, .lede, code, .terminal, .log, dd, label, .button, .rail-button, input, textarea')].filter(visible).slice(0, 60);
    for (const el of sample) {
      const sel = win.getComputedStyle(el, '::selection');
      const fg = parseColor(sel.color);
      const bg = parseColor(sel.backgroundColor);
      if (!fg || !bg || bg.a === 0) continue;
      const base = backgroundOf(el).color;
      const shownBg = blend(bg, base);
      const value = ratio(blend(fg, shownBg), shownBg);
      const style = win.getComputedStyle(el);
      const need = isLarge(style) ? 3 : 4.5;
      // The selection must also read as different from the lime fills.
      const lime = parseColor(win.getComputedStyle(doc.documentElement).getPropertyValue('--lime'));
      out.push({ kind: '::selection', target: describe(el), fg: hex(fg), bg: hex(shownBg), ratio: Math.round(value * 100) / 100, need, pass: value >= need, selectionIsLime: Boolean(lime && hex(lime) === hex(shownBg)) });
    }
    return out;
  }

  function placeholderChecks() {
    return [...doc.querySelectorAll('input[placeholder], textarea[placeholder]')].filter(visible).map((el) => {
      const ph = win.getComputedStyle(el, '::placeholder');
      return textPair('::placeholder', el, ph.color, win.getComputedStyle(el));
    }).filter(Boolean);
  }

  // Text drawn by ::before/::after (content strings such as " · declared", "✓").
  function pseudoTextChecks() {
    const out = [];
    for (const el of doc.querySelectorAll('body *')) {
      if (!visible(el)) continue;
      for (const pseudo of ['::before', '::after']) {
        const ps = win.getComputedStyle(el, pseudo);
        const content = ps.content;
        if (!content || content === 'none' || content === 'normal' || content === '""' || content === "''" || !/^["']/.test(content)) continue;
        const psBg = parseColor(ps.backgroundColor);
        const base = backgroundOf(el);
        const back = psBg && psBg.a > 0 ? { color: blend(psBg, base.color), complex: base.complex } : base;
        const pair = textPair(pseudo, el, ps.color, ps, back);
        if (pair) { pair.text = content.slice(0, 20); out.push(pair); }
      }
    }
    return out;
  }

  // WCAG 1.4.11: the boundary that identifies a form control needs 3:1
  // against the surface it sits on.
  function boundaryChecks() {
    const out = [];
    const controls = [...doc.querySelectorAll('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]), select, textarea, input.switch')].filter(visible);
    for (const el of controls) {
      const style = win.getComputedStyle(el);
      const border = parseColor(style.borderTopColor);
      const width = parseFloat(style.borderTopWidth);
      const outside = backgroundOf(el.parentElement).color;
      const inside = backgroundOf(el).color;
      const borderValue = border && width > 0 ? ratio(blend(border, outside), outside) : 1;
      const fillValue = ratio(inside, outside);
      const value = Math.max(borderValue, fillValue);
      out.push({ kind: 'control-boundary', target: describe(el) + (el.name ? `[name=${el.name}]` : ''), fg: border ? hex(blend(border, outside)) : 'none', bg: hex(outside), ratio: Math.round(value * 100) / 100, need: 3, pass: value >= 3, disabled: disabledControl(el) });
    }
    return out;
  }

  // Status dots and swatches (non-text, 3:1 against their own pill/row).
  function statusDotChecks() {
    const out = [];
    const dots = [...doc.querySelectorAll('.pill, .state-badge, .settings-source, .local-note, .kiri-read-dot, .svc-dot, .stage-key i')].filter(visible);
    for (const el of dots) {
      const own = el.matches('.kiri-read-dot, .svc-dot, .stage-key i');
      const style = own ? win.getComputedStyle(el) : win.getComputedStyle(el, '::before');
      const fill = parseColor(style.backgroundColor);
      if (!fill || fill.a === 0) continue;
      const back = own ? backgroundOf(el.parentElement).color : backgroundOf(el).color;
      const value = ratio(blend(fill, back), back);
      const label = (el.closest('[data-status]') || el.parentElement || el).innerText || '';
      out.push({ kind: 'status-dot', target: describe(el) + (el.dataset.status ? `[${el.dataset.status}]` : ''), fg: hex(blend(fill, back)), bg: hex(back), ratio: Math.round(value * 100) / 100, need: 3, pass: value >= 3, hasTextLabel: label.trim().length > 0 });
    }
    return out;
  }

  // Focus rings read from the element's current (forced or real) state.
  function focusRingChecks(selector) {
    const out = [];
    for (const el of [...doc.querySelectorAll(selector)].filter(visible)) {
      const style = win.getComputedStyle(el);
      if (style.outlineStyle === 'none' || parseFloat(style.outlineWidth) === 0) {
        const shadow = style.boxShadow && style.boxShadow !== 'none';
        out.push({ kind: 'focus-ring', target: describe(el), fg: 'none', bg: '', ratio: 0, need: 3, pass: shadow, note: shadow ? 'box-shadow ring (not measured)' : 'no outline' });
        continue;
      }
      const ring = parseColor(style.outlineColor);
      const offset = parseFloat(style.outlineOffset) || 0;
      const back = (offset > 0 ? backgroundOf(el.parentElement) : backgroundOf(el)).color;
      const value = ring ? ratio(blend(ring, back), back) : 0;
      out.push({ kind: 'focus-ring', target: describe(el), fg: ring ? hex(ring) : '?', bg: hex(back), ratio: Math.round(value * 100) / 100, need: 3, pass: value >= 3 });
    }
    return out;
  }

  // Generic computed-style text pass over every leaf-ish text node, used to
  // re-measure elements axe reports as "incomplete" (images, gradients).
  function textChecks(selector) {
    const out = [];
    const nodes = selector ? [...doc.querySelectorAll(selector)] : [...doc.querySelectorAll('body *')];
    for (const el of nodes) {
      if (!visible(el)) continue;
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (!own) continue;
      const pair = textPair('text', el, win.getComputedStyle(el).color, win.getComputedStyle(el));
      if (pair) out.push(pair);
    }
    return out;
  }

  async function axeRun(context) {
    const result = await win.axe.run(context || doc, { runOnly: { type: 'rule', values: ['color-contrast', 'link-in-text-block'] }, resultTypes: ['violations', 'incomplete'] });
    const pick = (list) => list.flatMap((rule) => rule.nodes.map((n) => ({
      rule: rule.id,
      target: n.target.join(' '),
      html: n.html.slice(0, 120),
      data: n.any.concat(n.all, n.none).map((c) => c.data).find(Boolean) || null,
      message: (n.any.concat(n.all, n.none).map((c) => c.message).find(Boolean) || '').slice(0, 200),
    })));
    return { violations: pick(result.violations), incomplete: pick(result.incomplete) };
  }

  win.__contrastAudit = {
    parseColor, ratio, backgroundOf, textChecks, focusRingChecks, axeRun,
    async full() {
      const axe = await axeRun();
      return {
        axe,
        selection: selectionChecks(),
        placeholder: placeholderChecks(),
        pseudoText: pseudoTextChecks(),
        boundary: boundaryChecks(),
        statusDots: statusDotChecks(),
        text: textChecks(),
      };
    },
  };
})(window);
