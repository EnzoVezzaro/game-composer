// Kitty pixel art: every sprite, isometric block and cover in the app is drawn
// here from code. No third-party art, no remote image. UMD so Node tests and the
// asset build script (scripts/build-pixel-art.cjs) use the same source.
(function definePixelArt(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (root) root.GCPixelArt = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  // Brand palette, read from desktop/assets/brand/kitty_logo.png: a dark
  // plum-grey cat with a white blaze, lime eyes and lime-rimmed headphones on
  // a graphite console with a lime cat emblem.
  const PALETTE = Object.freeze({
    K: '#1d1a2b', // outline
    D: '#3d3654', // fur
    d: '#2c2740', // fur shade
    W: '#f6f1e7', // white fur
    w: '#d8d0c4', // white shade
    P: '#f08db0', // ear / nose
    G: '#b8f03a', // lime
    g: '#79ad1c', // lime shade
    H: '#262139', // headphone shell
    C: '#4b4562', // console top
    c: '#332d47', // console front
    s: '#221e33', // console shadow
    E: '#c6f75a', // emblem
  });

  function grid(width, height) {
    const rows = Array.from({ length: height }, () => Array(width).fill('.'));
    const inside = (x, y) => x >= 0 && y >= 0 && x < width && y < height;
    const api = {
      width, height, rows,
      px(x, y, key) { if (inside(x, y)) rows[y][x] = key; return api; },
      rect(x, y, w, h, key) { for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) api.px(x + i, y + j, key); return api; },
      // Mirror a pixel across the vertical centre line.
      sym(x, y, key) { api.px(x, y, key); api.px(width - 1 - x, y, key); return api; },
      symRect(x, y, w, h, key) { api.rect(x, y, w, h, key); api.rect(width - x - w, y, w, h, key); return api; },
      rowsText() { return rows.map((row) => row.join('')); },
    };
    return api;
  }

  // 24 x 14 cat head with headphones (front view), shared by every cat sprite.
  function paintHead(g, top = 0) {
    const y = (n) => top + n;
    g.symRect(3, y(0), 2, 1, 'K');
    g.sym(2, y(1), 'K'); g.symRect(3, y(1), 2, 1, 'D'); g.sym(5, y(1), 'K');
    g.rect(8, y(0), 8, 1, 'H'); g.rect(9, y(0), 6, 1, 'g'); g.symRect(6, y(1), 2, 1, 'H');
    g.sym(2, y(2), 'K'); g.sym(3, y(2), 'D'); g.sym(4, y(2), 'P'); g.sym(5, y(2), 'D'); g.sym(6, y(2), 'K');
    g.sym(2, y(3), 'K'); g.sym(3, y(3), 'D'); g.symRect(4, y(3), 2, 1, 'P'); g.sym(6, y(3), 'D'); g.rect(7, y(3), 10, 1, 'K');
    g.sym(1, y(4), 'H'); g.sym(2, y(4), 'K'); g.rect(3, y(4), 18, 1, 'D');
    for (let r = 5; r <= 9; r += 1) {
      g.sym(0, y(r), 'H'); g.sym(1, y(r), r === 5 || r === 9 ? 'g' : 'G'); g.sym(2, y(r), 'K'); g.rect(3, y(r), 18, 1, 'D');
    }
    g.rect(3, y(4), 18, 1, 'D');
    // Eyes: 2x2 lime with a dark pupil, one row of shade above.
    g.symRect(5, y(6), 2, 1, 'G'); g.sym(5, y(7), 'G'); g.sym(6, y(7), 'K');
    g.symRect(5, y(5), 2, 1, 'd');
    // White blaze and muzzle.
    g.rect(10, y(7), 4, 1, 'W');
    g.rect(9, y(8), 6, 1, 'W');
    g.rect(6, y(9), 12, 1, 'W'); g.rect(11, y(9), 2, 1, 'P');
    g.sym(1, y(10), 'H'); g.sym(2, y(10), 'K'); g.sym(3, y(10), 'D'); g.rect(4, y(10), 16, 1, 'W'); g.sym(10, y(10), 'K');
    g.sym(2, y(11), 'K'); g.sym(3, y(11), 'D'); g.rect(4, y(11), 16, 1, 'W'); g.symRect(11, y(11), 1, 1, 'K');
    g.sym(3, y(12), 'K'); g.sym(4, y(12), 'D'); g.rect(5, y(12), 14, 1, 'W'); g.symRect(5, y(12), 1, 1, 'w');
    g.symRect(4, y(13), 2, 1, 'K'); g.sym(6, y(13), 'D'); g.rect(7, y(13), 10, 1, 'w');
    // Whiskers.
    g.sym(0, y(11), 'w'); g.sym(1, y(11), 'w');
    return g;
  }

  function catHead() {
    return paintHead(grid(24, 14)).rowsText();
  }

  // Cat sitting on the Kitty console: rail mark and app identity.
  function catConsole() {
    const g = grid(28, 30);
    const x0 = 2;
    const head = paintHead(grid(24, 14));
    head.rows.forEach((row, j) => row.forEach((key, i) => { if (key !== '.') g.px(x0 + i, j, key); }));
    // Body and paws.
    g.rect(x0 + 4, 14, 16, 1, 'K'); g.rect(x0 + 5, 14, 14, 1, 'D'); g.rect(x0 + 9, 14, 6, 1, 'W');
    g.rect(x0 + 3, 15, 18, 1, 'D'); g.px(x0 + 3, 15, 'K'); g.px(x0 + 20, 15, 'K'); g.rect(x0 + 8, 15, 8, 1, 'W');
    g.rect(x0 + 3, 16, 18, 1, 'D'); g.px(x0 + 3, 16, 'K'); g.px(x0 + 20, 16, 'K'); g.rect(x0 + 9, 16, 6, 1, 'W'); g.rect(x0 + 4, 16, 2, 1, 'd'); g.rect(x0 + 18, 16, 2, 1, 'd');
    g.rect(x0 + 3, 17, 18, 1, 'K'); g.rect(x0 + 4, 17, 4, 1, 'W'); g.rect(x0 + 16, 17, 4, 1, 'W');
    g.rect(x0 + 4, 18, 4, 1, 'w'); g.rect(x0 + 16, 18, 4, 1, 'w');
    // Console: top face, front face, lime d-pad, emblem, buttons, shadow.
    g.rect(1, 18, 26, 1, 'K');
    g.rect(1, 19, 26, 2, 'C'); g.px(0, 19, 'K'); g.px(27, 19, 'K'); g.px(0, 20, 'K'); g.px(27, 20, 'K');
    g.rect(x0 + 4, 18, 4, 1, 'w'); g.rect(x0 + 16, 18, 4, 1, 'w');
    g.rect(0, 21, 28, 1, 'K');
    g.rect(1, 22, 26, 6, 'c'); g.px(0, 22, 'K'); g.px(27, 22, 'K');
    for (let r = 22; r < 28; r += 1) { g.px(0, r, 'K'); g.px(27, r, 'K'); }
    g.rect(4, 23, 1, 3, 'G'); g.rect(3, 24, 3, 1, 'G');
    g.rect(21, 23, 2, 2, 'G'); g.rect(24, 24, 2, 2, 'g');
    // Emblem: a tiny lime cat head.
    g.px(11, 23, 'E'); g.px(16, 23, 'E'); g.rect(11, 24, 6, 1, 'E'); g.rect(11, 25, 6, 1, 'E'); g.px(12, 24, 'c'); g.px(15, 24, 'c'); g.rect(12, 26, 4, 1, 'E');
    g.rect(0, 28, 28, 1, 'K'); g.rect(1, 29, 26, 1, 's');
    return g.rowsText();
  }

  // Head plus two paws holding an edge: the tour card's peeking cat.
  function catPeek() {
    const g = grid(24, 17);
    paintHead(g, 0);
    g.rect(2, 14, 20, 1, 'K'); g.rect(3, 14, 18, 1, 'D'); g.rect(8, 14, 8, 1, 'W');
    g.rect(2, 15, 5, 1, 'K'); g.rect(3, 15, 3, 1, 'W'); g.rect(17, 15, 5, 1, 'K'); g.rect(18, 15, 3, 1, 'W');
    g.rect(2, 16, 5, 1, 'K'); g.rect(3, 16, 3, 1, 'w'); g.rect(17, 16, 5, 1, 'K'); g.rect(18, 16, 3, 1, 'w');
    return g.rowsText();
  }

  // Flat 22 x 14 gamepad for the Discover card.
  function gamepad() {
    const g = grid(22, 14);
    g.rect(3, 1, 16, 1, 'K'); g.rect(1, 2, 20, 1, 'K'); g.rect(2, 2, 18, 1, '#8d8aa6');
    g.rect(0, 3, 22, 7, 'K'); g.rect(1, 3, 20, 7, '#a9a6c0'); g.rect(1, 9, 20, 1, '#77738f');
    g.rect(0, 10, 7, 3, 'K'); g.rect(15, 10, 7, 3, 'K'); g.rect(1, 10, 5, 2, '#77738f'); g.rect(16, 10, 5, 2, '#77738f');
    g.rect(4, 4, 2, 5, 'G'); g.rect(2, 5, 6, 2, 'G'); g.rect(4, 7, 2, 1, 'g');
    g.rect(15, 4, 2, 2, 'G'); g.rect(17, 6, 2, 2, 'G'); g.rect(13, 6, 2, 2, 'G'); g.rect(15, 8, 2, 1, 'g');
    g.rect(9, 6, 1, 1, '#4b4562'); g.rect(12, 6, 1, 1, '#4b4562');
    return g.rowsText();
  }

  // ---------- SVG output ----------

  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const colorOf = (key, palette) => (key.length > 1 ? key : palette[key]);

  // Rows of single-char keys (or '#rrggbb' tokens via spriteRows) -> SVG rects,
  // merging horizontal runs so the file stays small.
  function rowsToRects(rows, palette = PALETTE, offset = { x: 0, y: 0 }) {
    const out = [];
    rows.forEach((row, y) => {
      const cells = Array.isArray(row) ? row : tokenize(row);
      let x = 0;
      while (x < cells.length) {
        const key = cells[x];
        if (key === '.') { x += 1; continue; }
        let run = 1;
        while (x + run < cells.length && cells[x + run] === key) run += 1;
        const fill = colorOf(key, palette);
        if (fill) out.push(`<rect x="${x + offset.x}" y="${y + offset.y}" width="${run}" height="1" fill="${fill}"/>`);
        x += run;
      }
    });
    return out.join('');
  }
  function tokenize(row) {
    // A row string may contain '#rrggbb' literals produced by grid().rowsText().
    const cells = [];
    for (let i = 0; i < row.length; i += 1) {
      if (row[i] === '#') { cells.push(row.slice(i, i + 7)); i += 6; } else cells.push(row[i]);
    }
    return cells;
  }
  function spriteSize(rows) {
    return { width: Math.max(...rows.map((row) => tokenize(row).length)), height: rows.length };
  }

  function svgDocument(width, height, body, title) {
    const label = title ? ` role="img" aria-label="${esc(title)}"` : ' aria-hidden="true"';
    const heading = title ? `<title>${esc(title)}</title>` : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" shape-rendering="crispEdges"${label}>${heading}${body}</svg>`;
  }

  function spriteSvg(rows, title = '') {
    const { width, height } = spriteSize(rows);
    return svgDocument(width, height, rowsToRects(rows), title);
  }

  // ---------- Isometric pixel blocks (quick-start illustrations) ----------

  // A face is an N x N pixel grid; three transformed groups make a cube. The
  // matrices are the standard 2:1 isometric projection.
  function face(rows, transform) {
    return `<g transform="${transform}">${rowsToRects(rows)}</g>`;
  }
  function textureRows(size, pick) {
    return Array.from({ length: size }, (_, y) => Array.from({ length: size }, (_, x) => pick(x, y)));
  }
  function seeded(seed) {
    let state = 2166136261;
    for (const char of String(seed)) { state ^= char.charCodeAt(0); state = Math.imul(state, 16777619); }
    return () => {
      state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
      return ((state >>> 0) % 10000) / 10000;
    };
  }
  function isoCube(top, left, right, size = 8, unit = 2) {
    const s = size * unit;
    const cx = s * 0.866; // half width of the cube silhouette
    const w = Math.ceil(cx * 2);
    const h = Math.ceil(s * 2);
    const k = (unit * 0.866).toFixed(4);
    const half = (unit * 0.5).toFixed(4);
    const u = unit.toFixed(4);
    const parts = [
      face(top, `matrix(${k} ${half} -${k} ${half} ${cx.toFixed(3)} 0)`),
      face(left, `matrix(${k} ${half} 0 ${u} 0 ${(s * 0.5).toFixed(3)})`),
      face(right, `matrix(${k} -${half} 0 ${u} ${cx.toFixed(3)} ${s.toFixed(3)})`),
    ];
    return { width: w, height: h, body: parts.join('') };
  }

  function grassBlock() {
    const r = seeded('grass');
    const n = 8;
    const unit = 2;
    const top = textureRows(n, () => (r() > 0.7 ? '#9be04a' : r() > 0.4 ? '#7cc93a' : '#68b52f'));
    const side = (shade) => textureRows(n, (x, y) => {
      if (y === 0 || (y === 1 && r() > 0.45)) return shade ? '#5aa02a' : '#6cbc33';
      const v = r();
      return shade ? (v > 0.7 ? '#6e4a2c' : '#5c3d24') : (v > 0.7 ? '#8b5e37' : v > 0.3 ? '#7a512f' : '#94683d');
    });
    const cube = isoCube(top, side(false), side(true));
    // A sapling on top so the block reads as "a new world".
    const sapling = grid(6, 7)
      .rect(1, 0, 4, 1, '#3f8a2a').rect(0, 1, 6, 2, '#56a832').px(2, 1, '#7cc93a').rect(1, 3, 4, 1, '#3f8a2a')
      .rect(2, 4, 2, 3, '#6e4a2c');
    const lift = 7 * unit;
    const tree = `<g transform="translate(${(cube.width / 2 - 3 * unit).toFixed(2)} 0) scale(${unit})">${rowsToRects(sapling.rowsText())}</g>`;
    return svgDocument(cube.width, cube.height + lift, `<g transform="translate(0 ${lift})">${cube.body}</g>${tree}`);
  }

  function bookshelf() {
    const n = 8;
    const books = ['#3d6fd1', '#e0583f', '#f2c14e', '#48a868', '#8a5cd6', '#e0583f', '#3d6fd1', '#f2c14e'];
    const front = textureRows(n, (x, y) => {
      if (x === 0 || x === n - 1 || y === 0 || y === n - 1 || y === 4) return '#7a4b25';
      return books[(x + (y > 4 ? 3 : 0)) % books.length];
    });
    const side = textureRows(n, (x, y) => (x === 0 || x === n - 1 || y === 0 || y === n - 1 ? '#6a3f1e' : '#9a6634'));
    const top = textureRows(n, (x, y) => ((x + y) % 3 === 0 ? '#b07a42' : '#c48a4b'));
    const cube = isoCube(top, side, front);
    return svgDocument(cube.width, cube.height, cube.body);
  }

  function crate() {
    const n = 8;
    const tex = (dark) => textureRows(n, (x, y) => {
      if (x === 0 || y === 0 || x === n - 1 || y === n - 1 || x === y || x === n - 1 - y) return dark ? '#7a4b25' : '#8f5a2c';
      return dark ? '#b07a42' : '#c99456';
    });
    const cube = isoCube(tex(false), tex(true), tex(false));
    return svgDocument(cube.width, cube.height, cube.body);
  }

  // ---------- Procedural covers (templates, catalog entries, projects) ----------

  const SKIES = Object.freeze([
    ['#7fd3f7', '#b9e9fb'], ['#8fb8ff', '#cfe0ff'], ['#ffb87a', '#ffe0b8'], ['#9be3c9', '#d6f6ea'],
    ['#c9a7ff', '#e9dcff'], ['#5fbfe0', '#a8e3f3'],
  ]);

  function hashString(value) {
    let h = 0;
    for (const char of String(value || '')) h = (Math.imul(h, 31) + char.charCodeAt(0)) | 0;
    return Math.abs(h);
  }

  // A 64 x 32 pixel landscape seeded by an id. `kind` only changes which object
  // stands in the scene; nothing on the cover claims a fact about the entry.
  function coverRows(seed, kind = 'template') {
    const W = 64;
    const H = 32;
    const r = seeded(seed);
    const [skyA, skyB] = SKIES[hashString(seed) % SKIES.length];
    const rows = Array.from({ length: H }, (_, y) => Array(W).fill(y < 12 ? skyA : skyB));
    const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < W && y < H) rows[y][x] = c; };
    const fill = (x, y, w, h, c) => { for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) set(x + i, y + j, c); };
    // Clouds.
    for (let i = 0; i < 3; i += 1) {
      const cx = Math.floor(r() * 56);
      const cy = 2 + Math.floor(r() * 8);
      fill(cx, cy, 8, 2, '#ffffff'); fill(cx + 2, cy - 1, 4, 1, '#ffffff'); fill(cx + 1, cy + 2, 6, 1, '#e8f4fb');
    }
    // Rolling ground: grass cap + dirt.
    let level = 22 + Math.floor(r() * 3);
    for (let x = 0; x < W; x += 4) {
      if (r() > 0.6) level = Math.max(19, Math.min(25, level + (r() > 0.5 ? 1 : -1)));
      fill(x, level, 4, 2, x % 8 === 0 ? '#6cbc33' : '#7cc93a');
      fill(x, level + 2, 4, H - level - 2, (x / 4) % 2 ? '#8b5e37' : '#7a512f');
      for (let y = level + 3; y < H; y += 3) if (r() > 0.6) set(x + Math.floor(r() * 4), y, '#5c3d24');
    }
    // Floating blocks and trees.
    for (let i = 0; i < 3; i += 1) {
      const bx = 4 + Math.floor(r() * 54);
      const by = 10 + Math.floor(r() * 6);
      fill(bx, by, 4, 1, '#6cbc33'); fill(bx, by + 1, 4, 2, '#8b5e37');
    }
    for (let i = 0; i < 2 + Math.floor(r() * 2); i += 1) {
      const tx = 2 + Math.floor(r() * 58);
      fill(tx + 1, 15, 1, 5, '#6e4a2c'); fill(tx - 1, 11, 5, 4, '#3f8a2a'); fill(tx, 10, 3, 1, '#56a832'); fill(tx, 12, 2, 1, '#56a832');
    }
    // The kind object: a cartridge for games, a console for consoles, a pad
    // for controllers, the Kitty console for templates.
    const ox = 40 + Math.floor(r() * 12);
    const oy = 15;
    if (kind === 'game') { fill(ox, oy, 7, 8, '#4b4562'); fill(ox + 1, oy + 1, 5, 4, '#f2c14e'); fill(ox + 1, oy + 6, 5, 1, '#262139'); }
    else if (kind === 'console') { fill(ox - 2, oy + 3, 11, 5, '#332d47'); fill(ox - 2, oy + 3, 11, 1, '#4b4562'); fill(ox, oy + 5, 2, 1, '#b8f03a'); fill(ox + 5, oy + 5, 2, 1, '#e0583f'); }
    else if (kind === 'controller') { fill(ox - 1, oy + 3, 10, 4, '#a9a6c0'); fill(ox, oy + 4, 3, 1, '#b8f03a'); fill(ox + 1, oy + 3, 1, 3, '#b8f03a'); fill(ox + 6, oy + 4, 1, 1, '#e0583f'); fill(ox + 7, oy + 5, 1, 1, '#3d6fd1'); }
    else { fill(ox - 1, oy + 2, 9, 6, '#332d47'); fill(ox - 1, oy + 2, 9, 1, '#4b4562'); fill(ox + 2, oy + 4, 3, 2, '#c6f75a'); set(ox + 2, oy + 3, '#c6f75a'); set(ox + 4, oy + 3, '#c6f75a'); }
    return rows;
  }

  function coverSvg(seed, kind = 'template') {
    const rows = coverRows(seed, kind);
    const body = rowsToRects(rows, PALETTE);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 32" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges" aria-hidden="true">${body}</svg>`;
  }

  function dataUri(svg) {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  return Object.freeze({
    PALETTE, catHead, catConsole, catPeek, gamepad, spriteSvg, spriteSize, rowsToRects,
    grassBlock, bookshelf, crate, coverRows, coverSvg, dataUri, hashString,
  });
});
