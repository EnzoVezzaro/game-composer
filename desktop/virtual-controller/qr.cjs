// Dependency-free QR encoder (byte mode, error-correction level M, versions
// 1-9). Enough for a LAN invite URL with a 24-byte token, generated entirely
// on this machine: no network call, no download, no external service.
'use strict';

// [number of blocks, data codewords per block] per version at error
// correction level M. The ECC codeword count is uniform across the blocks of
// each version and verified against the total codeword count. Versions 1-9
// keep byte-mode character counts at 8 bits, which covers any LAN invite URL.
const TABLE = Object.freeze({
  1: { groups: [[1, 16]], ecc: 10 }, 2: { groups: [[1, 28]], ecc: 16 },
  3: { groups: [[1, 44]], ecc: 26 }, 4: { groups: [[2, 32]], ecc: 18 },
  5: { groups: [[2, 43]], ecc: 24 }, 6: { groups: [[4, 27]], ecc: 16 },
  7: { groups: [[4, 31]], ecc: 18 }, 8: { groups: [[2, 38], [2, 39]], ecc: 22 },
  9: { groups: [[3, 36], [2, 37]], ecc: 22 },
});

const ALIGN = Object.freeze({
  1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30],
  6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50],
});

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
{
  let value = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = value;
    LOG[value] = i;
    value <<= 1;
    if (value & 0x100) value ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
}

function mul(a, b) {
  return a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]];
}

function generator(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= mul(poly[j], EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function eccFor(data, degree, gen) {
  const remainder = new Array(degree).fill(0);
  for (const byte of data) {
    const factor = byte ^ remainder[0];
    remainder.shift();
    remainder.push(0);
    for (let i = 0; i < degree; i++) remainder[i] ^= mul(gen[i + 1], factor);
  }
  return remainder;
}

function bitBuffer() {
  const bytes = [];
  let count = 0;
  return {
    push(value, length) {
      for (let i = length - 1; i >= 0; i--) {
        if (!count) bytes.push(0);
        if ((value >> i) & 1) bytes[bytes.length - 1] |= 0x80 >> count;
        count = (count + 1) & 7;
      }
    },
    get length() { return bytes.length * 8 - (count ? 8 - count : 0); },
    bytes,
  };
}

function encodePayload(text) {
  const data = Buffer.from(String(text), 'utf8');
  if (data.length > 0xff) throw new RangeError('QR payload too long for byte mode in versions 1-9');
  const bits = bitBuffer();
  bits.push(0b0100, 4); // byte mode
  bits.push(data.length, 8);
  for (const byte of data) bits.push(byte, 8);
  return bits;
}

function capacityFor(version) {
  return TABLE[version].groups.reduce((sum, [count, data]) => sum + count * data, 0);
}

function codewords(bits, version) {
  const { groups, ecc } = TABLE[version];
  const totalBits = capacityFor(version) * 8;
  if (bits.length > totalBits) return null;
  bits.push(0, Math.min(4, totalBits - bits.length));
  while (bits.length % 8) bits.push(0, 1);
  const pads = [0xec, 0x11];
  let padIndex = 0;
  while (bits.length < totalBits) bits.push(pads[padIndex++ % 2], 8);

  const gen = generator(ecc);
  const blocks = [];
  let offset = 0;
  for (const [count, dataLength] of groups) {
    for (let i = 0; i < count; i++) {
      const payload = bits.bytes.slice(offset, offset + dataLength);
      offset += dataLength;
      blocks.push({ payload, ecc: eccFor(payload, ecc, gen) });
    }
  }
  const result = [];
  const maxData = Math.max(...blocks.map((block) => block.payload.length));
  for (let i = 0; i < maxData; i++) for (const block of blocks) if (i < block.payload.length) result.push(block.payload[i]);
  for (let i = 0; i < ecc; i++) for (const block of blocks) result.push(block.ecc[i]);
  return result;
}

function createGrid(version) {
  const size = 17 + 4 * version;
  const modules = new Uint8Array(size * size);
  const reserved = new Uint8Array(size * size);
  const set = (row, col, dark, fixed = true) => {
    if (row < 0 || col < 0 || row >= size || col >= size) return;
    modules[row * size + col] = dark ? 1 : 0;
    if (fixed) reserved[row * size + col] = 1;
  };

  for (const [finderRow, finderCol] of [[0, 0], [0, size - 7], [size - 7, 0]]) {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const inside = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark = inside && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        set(finderRow + dr, finderCol + dc, dark);
      }
    }
  }
  for (let i = 8; i < size - 8; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  const coords = ALIGN[version] || [];
  for (let r = 0; r < coords.length; r++) {
    for (let c = 0; c < coords.length; c++) {
      const row = coords[r];
      const col = coords[c];
      if ((row === 6 && col === 6) || (row === 6 && col === size - 7) || (row === size - 7 && col === 6)) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          set(row + dr, col + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
        }
      }
    }
  }
  // Reserve both format strips; their values are written after masking.
  // The second copy occupies only columns/rows size-8 .. size-1, so reserving
  // size-9 as well would silently drop a data bit.
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) { set(8, i, false); set(i, 8, false); }
  }
  for (let i = 0; i < 8; i++) {
    set(8, size - 1 - i, false);
    set(size - 1 - i, 8, false);
  }
  if (version >= 7) {
    for (let i = 0; i < 18; i++) {
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      set(b, a, false);
      set(a, b, false);
    }
  }
  return { size, modules, reserved };
}

function placeData(grid, codewords) {
  const { size, modules, reserved } = grid;
  let index = 0;
  let upward = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col = 5;
    for (let step = 0; step < size; step++) {
      const row = upward ? size - 1 - step : step;
      for (let offset = 0; offset < 2; offset++) {
        const c = col - offset;
        if (reserved[row * size + c]) continue;
        const hasData = index < codewords.length * 8;
        const byte = hasData ? codewords[index >> 3] : 0;
        modules[row * size + c] = hasData ? (byte >> (7 - (index & 7))) & 1 : 0;
        index++;
      }
    }
    upward = !upward;
  }
}

function maskBit(mask, row, col) {
  switch (mask) {
    case 0: return (row + col) % 2 === 0;
    case 1: return row % 2 === 0;
    case 2: return col % 3 === 0;
    case 3: return (row + col) % 3 === 0;
    case 4: return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
    case 5: return (row * col) % 2 + (row * col) % 3 === 0;
    case 6: return ((row * col) % 2 + (row * col) % 3) % 2 === 0;
    default: return ((row + col) % 2 + (row * col) % 3) % 2 === 0;
  }
}

function penalty(modules, size, reserved) {
  let score = 0;
  const at = (row, col) => modules[row * size + col];
  for (let row = 0; row < size; row++) {
    let run = 1;
    for (let col = 1; col < size; col++) {
      if (at(row, col) === at(row, col - 1)) run++;
      else { if (run >= 5) score += 3 + run - 5; run = 1; }
    }
    if (run >= 5) score += 3 + run - 5;
  }
  for (let col = 0; col < size; col++) {
    let run = 1;
    for (let row = 1; row < size; row++) {
      if (at(row, col) === at(row - 1, col)) run++;
      else { if (run >= 5) score += 3 + run - 5; run = 1; }
    }
    if (run >= 5) score += 3 + run - 5;
  }
  for (let row = 0; row < size - 1; row++) {
    for (let col = 0; col < size - 1; col++) {
      const value = at(row, col);
      if (value === at(row, col + 1) && value === at(row + 1, col) && value === at(row + 1, col + 1)) score += 3;
    }
  }
  const pattern1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
  const pattern2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
  const matches = (get) => {
    let found = 0;
    for (let i = 0; i + 11 <= size; i++) {
      let a = true;
      let b = true;
      for (let j = 0; j < 11; j++) {
        if (get(i + j) !== pattern1[j]) a = false;
        if (get(i + j) !== pattern2[j]) b = false;
      }
      if (a) found++;
      if (b) found++;
    }
    return found;
  };
  for (let row = 0; row < size; row++) score += 40 * matches((col) => at(row, col));
  for (let col = 0; col < size; col++) score += 40 * matches((row) => at(row, col));
  let dark = 0;
  for (let i = 0; i < modules.length; i++) dark += modules[i];
  score += 10 * Math.floor(Math.abs(dark * 20 - modules.length * 10) / modules.length);
  return score;
}

function writeFormat(grid, mask) {
  const { size, modules } = grid;
  const data = mask; // ECC level M has format bits 00
  let remainder = data;
  for (let i = 0; i < 10; i++) remainder = (remainder << 1) ^ ((remainder >>> 9) ? 0x537 : 0);
  const bits = ((data << 10) | (remainder & 0x3ff)) ^ 0x5412;
  const bit = (i) => (bits >> i) & 1;
  const set = (row, col, value) => { modules[row * size + col] = value ? 1 : 0; };
  for (let i = 0; i <= 5; i++) set(i, 8, bit(i));
  set(7, 8, bit(6));
  set(8, 8, bit(7));
  set(8, 7, bit(8));
  for (let i = 9; i < 15; i++) set(8, 14 - i, bit(i));
  for (let i = 0; i < 8; i++) set(8, size - 1 - i, bit(i));
  for (let i = 8; i < 15; i++) set(size - 15 + i, 8, bit(i));
  set(size - 8, 8, 1); // dark module
}

function writeVersion(grid, version) {
  if (version < 7) return;
  const { size, modules } = grid;
  let remainder = version;
  for (let i = 0; i < 12; i++) remainder = (remainder << 1) ^ ((remainder >>> 11) ? 0x1f25 : 0);
  const bits = (version << 12) | (remainder & 0xfff);
  for (let i = 0; i < 18; i++) {
    const value = (bits >> i) & 1;
    const a = size - 11 + (i % 3);
    const b = Math.floor(i / 3);
    modules[b * size + a] = value;
    modules[a * size + b] = value;
  }
}

function encode(text) {
  const bits = encodePayload(text);
  let version = 0;
  for (let candidate = 1; candidate <= 9; candidate++) {
    if (bits.length <= capacityFor(candidate) * 8) { version = candidate; break; }
  }
  if (!version) throw new RangeError('QR payload does not fit versions 1-9');
  const bytes = codewords(bits, version);
  const base = createGrid(version);
  placeData(base, bytes);
  let best = null;
  for (let mask = 0; mask < 8; mask++) {
    const modules = Uint8Array.from(base.modules);
    for (let row = 0; row < base.size; row++) {
      for (let col = 0; col < base.size; col++) {
        const index = row * base.size + col;
        if (!base.reserved[index] && maskBit(mask, row, col)) modules[index] ^= 1;
      }
    }
    const candidate = { ...base, modules, mask };
    writeFormat(candidate, mask);
    writeVersion(candidate, version);
    const score = penalty(modules, base.size, base.reserved);
    if (!best || score < best.score) best = { ...candidate, score };
  }
  writeFormat(best, best.mask);
  writeVersion(best, version);
  return { version, size: best.size, mask: best.mask, modules: best.modules, payload: String(text) };
}

function svg(text, { margin = 4, scale = 1, dark = '#111827', light = '#ffffff' } = {}) {
  const qr = encode(text);
  const side = qr.size + margin * 2;
  let path = '';
  for (let row = 0; row < qr.size; row++) {
    for (let col = 0; col < qr.size; col++) {
      if (qr.modules[row * qr.size + col]) path += `M${col + margin} ${row + margin}h1v1h-1z`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${side * scale}" height="${side * scale}" viewBox="0 0 ${side} ${side}" shape-rendering="crispEdges" role="img" aria-label="Phone controller invite"><rect width="${side}" height="${side}" fill="${light}"/><path d="${path}" fill="${dark}"/></svg>`;
}

module.exports = {
  encode, svg, TABLE, ALIGN,
  _debug: { encodePayload, codewords, capacityFor, createGrid, placeData, maskBit, writeFormat, writeVersion, penalty },
};
