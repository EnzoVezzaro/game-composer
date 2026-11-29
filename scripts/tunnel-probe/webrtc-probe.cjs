// Real comparison: WebSocket through a cloudflared quick tunnel vs a WebRTC
// DataChannel whose signaling runs over that same tunnel. Two separate
// headless Chromium contexts play "desktop" and "phone" (mobile viewport).
// Mode "all" allows host candidates (same-LAN shortcut); mode "srflx" drops
// host candidates so the pair must go through the public (STUN) address, which
// is the path a phone away from home would need. No TURN: there is no
// no-account TURN service to rely on.
// usage: node scripts/tunnel-probe/webrtc-probe.cjs [--out file.json]
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const ws = require('../../desktop/virtual-controller/ws-lite.cjs');
const { createQuickTunnel } = require('../../desktop/virtual-controller/tunnel.cjs');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/Users/mac/.local/lib/node_modules/playwright');

const OUT = (() => { const i = process.argv.indexOf('--out'); return i > 0 ? process.argv[i + 1] : null; })();
const N = 60;

const PAGE = `<!doctype html><meta charset=utf-8><title>rtc probe</title><body><script>
(async () => {
  const q = new URLSearchParams(location.search);
  const role = q.get('role'); const mode = q.get('mode'); const N = ${N};
  const sig = new WebSocket('wss://' + location.host + '/sig?role=' + role + '&mode=' + mode);
  await new Promise((r) => sig.onopen = r);
  const send = (m) => sig.send(JSON.stringify(m));
  const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }] });
  pc.onicecandidate = (e) => {
    if (!e.candidate) return;
    if (mode === 'srflx' && / typ host /.test(e.candidate.candidate)) return;
    send({ cand: e.candidate.toJSON() });
  };
  const stats = async () => {
    const s = await pc.getStats(); let pair = null; const c = {};
    s.forEach((v) => { if (v.type === 'candidate-pair' && v.nominated && v.state === 'succeeded') pair = v; if (v.type.endsWith('candidate')) c[v.id] = v; });
    return pair ? { local: c[pair.localCandidateId]?.candidateType, remote: c[pair.remoteCandidateId]?.candidateType, rttMs: pair.currentRoundTripTime * 1000 } : null;
  };
  const pctl = (arr) => { arr.sort((a, b) => a - b); const p = (x) => +arr[Math.min(arr.length - 1, Math.floor(x * arr.length))].toFixed(1); return { n: arr.length, min: p(0), p50: p(0.5), p95: p(0.95), max: p(1) }; };
  sig.onmessage = async (ev) => {
    const m = JSON.parse(ev.data);
    if (m.hello && role === 'desk') {
      const dc = pc.createDataChannel('pad', { ordered: false, maxRetransmits: 0 });
      dc.onmessage = (e) => dc.send(e.data);
      await pc.setLocalDescription(await pc.createOffer());
      send({ sdp: pc.localDescription });
    }
    if (m.sdp) {
      await pc.setRemoteDescription(m.sdp);
      if (m.sdp.type === 'offer') { await pc.setLocalDescription(await pc.createAnswer()); send({ sdp: pc.localDescription }); }
    }
    if (m.cand) { try { await pc.addIceCandidate(m.cand); } catch {} }
  };
  if (role !== 'phone') { window.__ready = true; return; }
  const t0 = performance.now();
  pc.ondatachannel = (e) => {
    const dc = e.channel; const rtts = [];
    dc.onopen = async () => {
      const openMs = performance.now() - t0;
      const ping = () => dc.send(String(performance.now()));
      dc.onmessage = async (msg) => {
        rtts.push(performance.now() - Number(msg.data));
        if (rtts.length < N) return setTimeout(ping, 20);
        window.__dc = { ok: true, openMs: +openMs.toFixed(0), rtt: pctl(rtts), pair: await stats() };
      };
      ping();
    };
  };
  send({ hello: true });
  setTimeout(() => { if (!window.__dc) window.__dc = { ok: false, reason: 'no DataChannel in 20 s', iceState: pc.iceConnectionState }; }, 20000);
  const echo = new WebSocket('wss://' + location.host + '/echo'); const wr = [];
  echo.onopen = () => echo.send(String(performance.now()));
  echo.onmessage = (msg) => { wr.push(performance.now() - Number(msg.data)); if (wr.length < N) setTimeout(() => echo.send(String(performance.now())), 20); else window.__ws = { ok: true, rtt: pctl(wr) }; };
})();
</script>`;

async function main() {
  const peers = new Map();
  const server = http.createServer((req, res) => {
    if (req.url === '/__kitty_ready') { res.writeHead(204, { 'X-Kitty-Pad': '1' }); return res.end(); }
    res.writeHead(200, { 'content-type': 'text/html', 'cache-control': 'no-store' });
    res.end(PAGE);
  });
  server.on('upgrade', (req, socket) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/echo') {
      const conn = ws.acceptUpgrade(req, socket, { maxPayload: 256, onMessage: (t) => conn.send(t) });
      return;
    }
    if (url.pathname !== '/sig') return ws.rejectUpgrade(socket, '404 Not Found');
    const role = url.searchParams.get('role');
    const key = `${url.searchParams.get('mode')}:${role}`;
    const other = `${url.searchParams.get('mode')}:${role === 'desk' ? 'phone' : 'desk'}`;
    const conn = ws.acceptUpgrade(req, socket, { maxPayload: 8192, onMessage: (t) => peers.get(other)?.send(t), onClose: () => peers.delete(key) });
    peers.set(key, conn);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const tunnel = createQuickTunnel({ port: server.address().port });
  const report = { startedAt: new Date().toISOString(), stun: 'stun:stun.cloudflare.com:3478', turn: 'none', modes: {} };
  let browser = null;
  try {
    const info = await tunnel.start();
    report.tunnelReadyMs = info.timings.readyMs;
    const ip = await require('../../desktop/virtual-controller/tunnel.cjs').publicResolve(info.host);
    browser = await chromium.launch({ headless: true, args: [`--host-resolver-rules=MAP ${info.host} ${ip}`] });
    for (const mode of ['all', 'srflx']) {
      const desk = await (await browser.newContext()).newPage();
      const phone = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
      await desk.goto(`${info.url}/?role=desk&mode=${mode}`);
      await desk.waitForFunction(() => window.__ready === true);
      await phone.goto(`${info.url}/?role=phone&mode=${mode}`);
      await phone.waitForFunction(() => window.__dc && window.__ws, null, { timeout: 40_000 });
      report.modes[mode] = { dataChannel: await phone.evaluate(() => window.__dc), websocketViaTunnel: await phone.evaluate(() => window.__ws) };
      await desk.context().close(); await phone.context().close();
    }
    report.outcome = 'ok';
  } catch (error) {
    report.outcome = 'failed'; report.error = error.message;
  } finally {
    await browser?.close();
    await tunnel.stop();
    server.close();
    report.tunnelStateAfter = tunnel.state;
  }
  const text = JSON.stringify(report, null, 2);
  if (OUT) { fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, text + '\n'); }
  console.log(text);
}

main().then(() => process.exit(0), (error) => { console.error(error); process.exit(1); });
