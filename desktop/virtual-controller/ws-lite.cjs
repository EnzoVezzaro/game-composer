// Minimal RFC 6455 server side for the phone pad: accept handshake, read
// masked client text frames, write unmasked server frames. Dependency-free on
// purpose (the bridge ships inside the app bundle with no node_modules).
// Fragmented frames, binary frames and oversized payloads are protocol errors:
// the pad only ever sends short JSON text messages.
'use strict';

const crypto = require('node:crypto');

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const OP = Object.freeze({ TEXT: 0x1, CLOSE: 0x8, PING: 0x9, PONG: 0xa });

function acceptKey(key) {
  return crypto.createHash('sha1').update(String(key) + WS_GUID).digest('base64');
}

function isValidKey(key) {
  try { return Buffer.from(String(key || ''), 'base64').length === 16; } catch { return false; }
}

function encodeFrame(data, opcode = OP.TEXT) {
  const payload = Buffer.isBuffer(data) ? data : Buffer.from(String(data), 'utf8');
  let head;
  if (payload.length < 126) head = Buffer.from([0x80 | opcode, payload.length]);
  else if (payload.length < 0x10000) {
    head = Buffer.alloc(4);
    head[0] = 0x80 | opcode; head[1] = 126; head.writeUInt16BE(payload.length, 2);
  } else {
    head = Buffer.alloc(10);
    head[0] = 0x80 | opcode; head[1] = 127; head.writeBigUInt64BE(BigInt(payload.length), 2);
  }
  return Buffer.concat([head, payload]);
}

// Returns push(chunk) -> [{ opcode, payload }]. Throws on anything a browser
// WebSocket client would never send for our protocol.
function createFrameReader({ maxPayload = 512 } = {}) {
  let buf = Buffer.alloc(0);
  return function push(chunk) {
    buf = buf.length ? Buffer.concat([buf, chunk]) : Buffer.from(chunk);
    if (buf.length > maxPayload * 8 + 64) throw new RangeError('client buffer overflow');
    const out = [];
    for (;;) {
      if (buf.length < 2) break;
      const fin = (buf[0] & 0x80) !== 0;
      const rsv = buf[0] & 0x70;
      const opcode = buf[0] & 0x0f;
      const masked = (buf[1] & 0x80) !== 0;
      if (!masked || rsv) throw new Error('protocol error: unmasked or reserved bits');
      let length = buf[1] & 0x7f;
      let offset = 2;
      if (length === 126) {
        if (buf.length < 4) break;
        length = buf.readUInt16BE(2); offset = 4;
      } else if (length === 127) throw new RangeError('frame too large');
      if (length > maxPayload) throw new RangeError('frame too large');
      if (buf.length < offset + 4 + length) break;
      const mask = buf.subarray(offset, offset + 4);
      const payload = Buffer.alloc(length);
      for (let i = 0; i < length; i++) payload[i] = buf[offset + 4 + i] ^ mask[i & 3];
      buf = buf.subarray(offset + 4 + length);
      if (!fin || opcode === 0x0) throw new Error('protocol error: fragmentation is not supported');
      if (![OP.TEXT, OP.CLOSE, OP.PING, OP.PONG].includes(opcode)) throw new Error('protocol error: unsupported opcode');
      out.push({ opcode, payload });
    }
    return out;
  };
}

function rejectUpgrade(socket, status) {
  try { socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); } catch { /* gone */ }
}

// Completes the handshake and returns a tiny connection object.
function acceptUpgrade(req, socket, { protocol = null, maxPayload = 512, onMessage, onClose } = {}) {
  const lines = ['HTTP/1.1 101 Switching Protocols', 'Upgrade: websocket', 'Connection: Upgrade',
    `Sec-WebSocket-Accept: ${acceptKey(req.headers['sec-websocket-key'])}`];
  if (protocol) lines.push(`Sec-WebSocket-Protocol: ${protocol}`);
  socket.write(lines.concat('', '').join('\r\n'));
  socket.setNoDelay?.(true);
  const read = createFrameReader({ maxPayload });
  let closed = false;
  const conn = {
    send(text) { if (!closed && socket.writable) socket.write(encodeFrame(text)); },
    close(code = 1000) {
      if (closed) return;
      const body = Buffer.alloc(2); body.writeUInt16BE(code, 0);
      try { socket.end(encodeFrame(body, OP.CLOSE)); } catch { /* gone */ }
      finish();
    },
    get closed() { return closed; },
  };
  function finish() {
    if (closed) return;
    closed = true;
    socket.destroy();
    onClose?.();
  }
  socket.on('data', (chunk) => {
    let frames;
    try { frames = read(chunk); } catch { return finish(); }
    for (const frame of frames) {
      if (frame.opcode === OP.CLOSE) return conn.close(1000);
      if (frame.opcode === OP.PING) { socket.write(encodeFrame(frame.payload, OP.PONG)); continue; }
      if (frame.opcode === OP.PONG) continue;
      try { onMessage?.(frame.payload.toString('utf8')); } catch { return finish(); }
      if (closed) return;
    }
  });
  socket.on('error', finish);
  socket.on('end', finish);
  socket.on('close', finish);
  return conn;
}

module.exports = { WS_GUID, OP, acceptKey, isValidKey, encodeFrame, createFrameReader, rejectUpgrade, acceptUpgrade };
