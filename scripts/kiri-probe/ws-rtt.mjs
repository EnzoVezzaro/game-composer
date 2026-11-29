// Measure WebSocket round trips to an echo endpoint (local or a share link).
// usage: node ws-rtt.mjs <ws(s)://host/ws> [count]
const [url, n = "50"] = process.argv.slice(2);
if (!/^wss?:\/\//.test(url ?? "")) { console.error("usage: node ws-rtt.mjs <ws(s)://host/ws> [count]"); process.exit(2); }
const count = Number(n); const rtts = [];
const ws = new WebSocket(url);
const fail = setTimeout(() => { console.log(`websocket: FAILED (no open in 10 s) ${url}`); process.exit(1); }, 10000);
let sent = 0;
const next = () => { sent++; ws.send(JSON.stringify({ i: sent, t: performance.now() })); };
ws.onopen = () => { clearTimeout(fail); console.log("websocket: open"); next(); };
ws.onerror = (e) => { console.log(`websocket: ERROR ${e.message ?? ""}`); process.exit(1); };
ws.onmessage = (m) => {
  rtts.push(performance.now() - JSON.parse(m.data).t);
  if (sent < count) return next();
  rtts.sort((a, b) => a - b);
  const p = (q) => rtts[Math.min(rtts.length - 1, Math.floor(q * rtts.length))].toFixed(1);
  console.log(`websocket echo x${rtts.length}: min=${rtts[0].toFixed(1)}ms p50=${p(0.5)}ms p95=${p(0.95)}ms max=${rtts.at(-1).toFixed(1)}ms`);
  ws.close(); process.exit(0);
};
