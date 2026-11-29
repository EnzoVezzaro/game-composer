// Contrast regression: loads every theme the Settings page offers (light,
// dark, system with a light OS and with a dark OS) straight from the shipped
// CSS and asserts WCAG AA for the token pairs the views actually draw.
// In-app measurements (axe-core + computed styles) live in
// scripts/contrast-audit/ and docs/CONTRAST-AUDIT.md; this test keeps the
// tokens from drifting back below the line.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SRC = path.join(__dirname, '..', 'src');
const tokensCss = fs.readFileSync(path.join(SRC, 'styles', 'tokens.css'), 'utf8');
const stylesCss = fs.readFileSync(path.join(SRC, 'styles.css'), 'utf8');

// ---------- tiny CSS model: rules with their @media context ----------
function stripComments(css) { return css.replace(/\/\*[\s\S]*?\*\//g, ''); }
function rules(css) {
  const out = [];
  const text = stripComments(css);
  const walk = (body, media) => {
    let i = 0;
    while (i < body.length) {
      const open = body.indexOf('{', i);
      if (open < 0) break;
      const prelude = body.slice(i, open).trim();
      let depth = 1; let j = open + 1;
      while (j < body.length && depth) { if (body[j] === '{') depth += 1; else if (body[j] === '}') depth -= 1; j += 1; }
      const inner = body.slice(open + 1, j - 1);
      if (prelude.startsWith('@media')) walk(inner, prelude);
      else if (!prelude.startsWith('@')) out.push({ selectors: prelude.split(',').map((s) => s.trim().replace(/"/g, "'")), media: media || '', body: inner });
      i = j;
    }
  };
  walk(text, '');
  return out;
}
function declarations(body) {
  const vars = {};
  for (const m of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);?/g)) vars[m[1]] = m[2].trim();
  return vars;
}

// Resolves custom properties on :root for a theme/OS/accent combination by
// applying every matching :root rule in source order (CSS cascade for equal
// specificity is good enough here: all token rules are :root[...] selectors
// and more specific blocks come later in the file).
const ROOT_RULES = rules(tokensCss + '\n' + stylesCss).filter((r) => r.selectors.some((s) => /^:root(\[[^\]]+\])*$/.test(s)));
function attrsOf(selector) {
  return [...selector.matchAll(/\[([\w-]+)(?:='([^']*)')?\]/g)].map((m) => [m[1], m[2]]);
}
function specificity(selector) { return attrsOf(selector).length; }
function resolveTheme({ theme, os, accent }) {
  const attrs = { 'data-theme': theme };
  if (accent) attrs['data-accent'] = accent;
  const mediaOk = (media) => !media || (/prefers-color-scheme:\s*dark/.test(media) ? os === 'dark' : /prefers-color-scheme:\s*light/.test(media) ? os === 'light' : true);
  const matches = [];
  ROOT_RULES.forEach((rule, order) => {
    if (!mediaOk(rule.media)) return;
    const hit = rule.selectors.filter((s) => /^:root(\[[^\]]+\])*$/.test(s)).find((s) => attrsOf(s).every(([k, v]) => attrs[k] !== undefined && (v === undefined || attrs[k] === v)));
    if (hit) matches.push({ order, spec: specificity(hit), vars: declarations(rule.body) });
  });
  matches.sort((a, b) => a.spec - b.spec || a.order - b.order);
  const vars = {};
  for (const m of matches) Object.assign(vars, m.vars);
  const get = (name, seen = new Set()) => {
    const raw = vars[name];
    if (!raw) throw new Error(`token ${name} undefined for ${JSON.stringify({ theme, os, accent })}`);
    const ref = raw.match(/^var\((--[\w-]+)\)$/);
    if (ref) { if (seen.has(ref[1])) throw new Error('cycle'); seen.add(ref[1]); return get(ref[1], seen); }
    return raw;
  };
  return get;
}

// ---------- WCAG maths ----------
function rgb(hex) { const h = hex.replace('#', ''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); }
function lum(hex) { return rgb(hex).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0); }
function ratio(a, b) { const x = lum(a); const y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }

// ---------- what is drawn on what ----------
const TEXT = 4.5;
const UI = 3;
const SURFACES = ['--ground', '--rail', '--surface', '--raised', '--lime-soft'];
const PAIRS = [
  ...SURFACES.flatMap((bg) => [['--ink', bg, TEXT], ['--muted', bg, TEXT]]),
  ...['--ground', '--surface', '--raised', '--lime-soft'].flatMap((bg) => ['--ok', '--info', '--warn', '--danger', '--lime-ink'].map((fg) => [fg, bg, TEXT])),
  ['--danger', '--danger-soft', TEXT], ['--muted', '--danger-soft', TEXT],
  ['--on-lime', '--lime', TEXT], ['--on-lime', '--lime-hover', TEXT],
  ['--terminal-ink', '--terminal-bg', TEXT],
  ['--on-selection', '--selection', TEXT],
  // Focus rings and form-control boundaries (WCAG 1.4.11 / 2.4.11).
  ...['--ground', '--rail', '--surface', '--raised', '--lime-soft'].map((bg) => ['--focus', bg, UI]),
  ...['--ground', '--rail', '--surface', '--raised'].map((bg) => ['--control-line', bg, UI]),
  // Status dots sit on their pill (raised) or the selected row (lime-soft).
  ...['--ok', '--info', '--danger', '--muted'].flatMap((fg) => [[fg, '--raised', UI], [fg, '--lime-soft', UI]]),
];

const ACCENTS = [...new Set([...tokensCss.matchAll(/data-accent='([\w-]+)'/g)].map((m) => m[1]))];
const COMBOS = [];
for (const [theme, os] of [['light', 'light'], ['light', 'dark'], ['dark', 'light'], ['dark', 'dark'], ['system', 'light'], ['system', 'dark']]) {
  for (const accent of ACCENTS.length ? ACCENTS : [null]) COMBOS.push({ theme, os, accent });
}

for (const combo of COMBOS) {
  test(`AA token pairs hold: theme=${combo.theme} os=${combo.os}${combo.accent ? ` accent=${combo.accent}` : ''}`, () => {
    const get = resolveTheme(combo);
    const failures = [];
    for (const [fg, bg, need] of PAIRS) {
      const value = ratio(get(fg), get(bg));
      if (value < need) failures.push(`${fg} ${get(fg)} on ${bg} ${get(bg)} = ${value.toFixed(2)} (< ${need})`);
    }
    assert.deepEqual(failures, []);
  });
}

test('system theme follows the OS exactly (no dark token leaks into a light OS)', () => {
  for (const accent of ACCENTS.length ? ACCENTS : [null]) {
    for (const os of ['light', 'dark']) {
      const system = resolveTheme({ theme: 'system', os, accent });
      const explicit = resolveTheme({ theme: os, os, accent });
      for (const name of ['--ground', '--surface', '--ink', '--muted', '--lime', '--lime-soft', '--lime-line', '--lime-ink', '--on-lime', '--focus', '--control-line', '--selection']) {
        assert.equal(system(name), explicit(name), `${name} differs for system/${os}${accent ? `/${accent}` : ''}`);
      }
    }
  }
});

test('every theme-system rule that applies dark values sits inside a dark media query', () => {
  for (const rule of rules(tokensCss + '\n' + stylesCss)) {
    if (!rule.selectors.some((s) => s.includes("[data-theme='system']"))) continue;
    assert.match(rule.media, /prefers-color-scheme:\s*dark/, `${rule.selectors.join(', ')} must live under @media (prefers-color-scheme: dark)`);
  }
});

test('selected text never uses the lime fill colour', () => {
  for (const combo of [{ theme: 'light', os: 'light' }, { theme: 'dark', os: 'dark' }, { theme: 'system', os: 'dark' }]) {
    const get = resolveTheme(combo);
    assert.notEqual(get('--selection').toLowerCase(), get('--lime').toLowerCase());
    assert.notEqual(get('--selection').toLowerCase(), get('--lime-soft').toLowerCase());
  }
});

test('form controls draw their boundary with the 3:1 control token, not the hairline', () => {
  const views = fs.readFileSync(path.join(SRC, 'styles', 'views.css'), 'utf8');
  assert.match(views, /input\[type="text"\][^{]*\{[^}]*border: 1\.5px solid var\(--control-line\)/);
  assert.match(views, /input\.switch \{[^}]*border: 1\.5px solid var\(--control-line\)/);
  assert.match(views, /::placeholder \{ color: var\(--muted\); opacity: 1; \}/);
});

test('no text is faded with opacity on the token colours that already sit at the AA line', () => {
  assert.doesNotMatch(stylesCss, /\.meta-key \{[^}]*opacity/);
  assert.doesNotMatch(stylesCss, /\.summary-item\[data-zero="true"\] \{ opacity/);
  assert.doesNotMatch(stylesCss, /\.button:disabled \{ opacity: 0\.5/);
});
