// Minimal PNG decoder and frame statistics for E2E evidence. Handles the
// 8-bit RGB/RGBA non-interlaced PNGs Chromium writes for screenshots.
const zlib = require('node:zlib');
const crypto = require('node:crypto');

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

function decodePng(buffer) {
  if (buffer.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let offset = 8;
  let header = null;
  const idat = [];
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      header = {
        width: data.readUInt32BE(0), height: data.readUInt32BE(4),
        depth: data[8], colorType: data[9], interlace: data[12],
      };
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    offset += 12 + length;
  }
  if (!header) throw new Error('PNG without IHDR');
  const channels = { 2: 3, 6: 4 }[header.colorType];
  if (header.depth !== 8 || !channels || header.interlace !== 0) {
    throw new Error(`unsupported PNG: depth=${header.depth} colorType=${header.colorType} interlace=${header.interlace}`);
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = header.width * channels;
  const out = Buffer.alloc(header.width * header.height * 4);
  const previous = Buffer.alloc(stride);
  const current = Buffer.alloc(stride);
  for (let y = 0; y < header.height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? current[x - channels] : 0;
      const b = previous[x];
      const c = x >= channels ? previous[x - channels] : 0;
      const value = line[x];
      current[x] = (filter === 0 ? value
        : filter === 1 ? value + a
          : filter === 2 ? value + b
            : filter === 3 ? value + ((a + b) >> 1)
              : value + paeth(a, b, c)) & 0xff;
    }
    for (let x = 0; x < header.width; x++) {
      const target = (y * header.width + x) * 4;
      out[target] = current[x * channels];
      out[target + 1] = current[x * channels + 1];
      out[target + 2] = current[x * channels + 2];
      out[target + 3] = channels === 4 ? current[x * channels + 3] : 255;
    }
    current.copy(previous);
  }
  return { width: header.width, height: header.height, rgba: out };
}

function frameStats(buffer) {
  const { width, height, rgba } = decodePng(buffer);
  const counts = new Map();
  for (let i = 0; i < rgba.length; i += 4) {
    const key = (rgba[i] << 16) | (rgba[i + 1] << 8) | rgba[i + 2];
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const total = width * height;
  const sorted = [...counts.values()].sort((a, b) => b - a);
  return {
    sha256: crypto.createHash('sha256').update(buffer).digest('hex'),
    bytes: buffer.length,
    width,
    height,
    distinctColours: counts.size,
    dominantColourShare: Number((sorted[0] / total).toFixed(4)),
    // Colours that cover at least 0.1% of the frame: ignores anti-aliasing noise.
    significantColours: sorted.filter((n) => n / total >= 0.001).length,
  };
}

// Share of pixels whose RGB changed by more than `threshold` on any channel.
function pixelDiff(bufferA, bufferB, threshold = 24) {
  const a = decodePng(bufferA);
  const b = decodePng(bufferB);
  if (a.width !== b.width || a.height !== b.height) {
    return { comparable: false, reason: `size ${a.width}x${a.height} vs ${b.width}x${b.height}` };
  }
  let changed = 0;
  for (let i = 0; i < a.rgba.length; i += 4) {
    if (Math.abs(a.rgba[i] - b.rgba[i]) > threshold
      || Math.abs(a.rgba[i + 1] - b.rgba[i + 1]) > threshold
      || Math.abs(a.rgba[i + 2] - b.rgba[i + 2]) > threshold) changed++;
  }
  const total = a.width * a.height;
  return { comparable: true, changedPixels: changed, changedShare: Number((changed / total).toFixed(5)) };
}

module.exports = { decodePng, frameStats, pixelDiff };
