// Disposable test server for share-smoke.sh: GET / returns a static page,
// GET /ws upgrades to a WebSocket that echoes every text frame. Node built-ins
// only, so it runs in a stock node:alpine image with no install. No game,
// no ROM, no Kitty code.
import { createServer } from "node:http";
import { createHash } from "node:crypto";

const PORT = Number(process.env.PORT || 8080);
const page = "<!doctype html><title>kiri-probe</title><h1>kiri-probe static test page</h1>";
const server = createServer((req, res) => {
  res.writeHead(200, { "content-type": "text/html", "x-probe-seen-host": req.headers.host ?? "",
    "x-probe-seen-proto": req.headers["x-forwarded-proto"] ?? "", "x-probe-seen-for": req.headers["x-forwarded-for"] ? "set" : "" });
  res.end(page);
});
server.on("upgrade", (req, socket) => {
  if (req.url !== "/ws" || !req.headers["sec-websocket-key"]) return socket.destroy();
  const accept = createHash("sha1").update(req.headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  let buf = Buffer.alloc(0);
  socket.on("data", (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 6) {
      const op = buf[0] & 0x0f; let len = buf[1] & 0x7f; let off = 2;
      if (len === 126) { len = buf.readUInt16BE(2); off = 4; } else if (len === 127) return socket.destroy();
      if (buf.length < off + 4 + len) return;
      const mask = buf.subarray(off, off + 4); const data = Buffer.from(buf.subarray(off + 4, off + 4 + len));
      for (let i = 0; i < data.length; i++) data[i] ^= mask[i % 4];
      buf = buf.subarray(off + 4 + len);
      if (op === 8) return socket.end();
      if (op !== 1) continue;
      const head = data.length < 126 ? Buffer.from([0x81, data.length]) : Buffer.from([0x81, 126, data.length >> 8, data.length & 255]);
      socket.write(Buffer.concat([head, data]));
    }
  });
  socket.on("error", () => {});
});
server.listen(PORT, "0.0.0.0", () => console.log(`kiri-probe echo on :${PORT}`));
