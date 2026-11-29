// Real measurement of a no-account tunnel (cloudflared quick tunnel, localhost.run, Pinggy)
// in front of a disposable loopback echo server. Measures: time to URL, time
// until the public URL answers, HTTPS/HTTP version, headers the origin sees,
// WebSocket support and RTT, and teardown (process exit + URL dead afterwards).
// usage: node scripts/tunnel-probe/tunnel-probe.mjs [--tool cloudflared|localhost.run|pinggy] [--protocol quic|http2] [--count 100] [--out file.json]
// Nothing is left running: the tunnel and the echo server are stopped on exit.
import { spawn, execFileSync, execFile } from "node:child_process";
import { promisify } from "node:util";
// Async on purpose: the echo origin lives in this process, so a blocking
// curl would stall it and every request through the tunnel would time out.
const run = async (cmd, argv) => (await promisify(execFile)(cmd, argv, { encoding: "utf8" })).stdout;
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, v, i, a) => (v.startsWith("--") ? [...acc, [v.slice(2), a[i + 1]]] : acc), []));
const PROTOCOL = args.protocol || "quic";
const TOOL = args.tool || "cloudflared";
const COUNT = Number(args.count || 100);
const CLOUDFLARED = process.env.CLOUDFLARED || "/opt/homebrew/bin/cloudflared";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = { tool: TOOL, protocol: PROTOCOL, startedAt: new Date().toISOString(), host: os.hostname() === "" ? "" : "this Mac" };
report.version = TOOL === "cloudflared" ? execFileSync(CLOUDFLARED, ["--version"], { encoding: "utf8" }).trim() : "ssh reverse tunnel (OpenSSH client)";

// ---- disposable echo origin (loopback only) -------------------------------
const seen = [];
const server = createServer((req, res) => {
  seen.push({ path: req.url, host: req.headers.host, origin: req.headers.origin ?? null, xff: Boolean(req.headers["x-forwarded-for"]),
    cfConnectingIp: Boolean(req.headers["cf-connecting-ip"]), proto: req.headers["x-forwarded-proto"] ?? null, remote: req.socket.remoteAddress });
  res.writeHead(200, { "content-type": "text/plain", "cache-control": "no-store" });
  res.end("probe-ok");
});
server.on("upgrade", (req, socket) => {
  seen.push({ path: req.url, upgrade: true, host: req.headers.host, origin: req.headers.origin ?? null, remote: req.socket.remoteAddress });
  const accept = createHash("sha1").update(req.headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  socket.setNoDelay(true);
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
      socket.write(Buffer.concat([Buffer.from([0x81, data.length]), data]));
    }
  });
  socket.on("error", () => socket.destroy());
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
report.origin = `http://127.0.0.1:${port} (loopback only)`;

// ---- tunnel ----------------------------------------------------------------
const emptyConfig = path.join(os.tmpdir(), `gc-cf-probe-${process.pid}.yml`);
fs.writeFileSync(emptyConfig, "{}\n");
const t0 = Date.now();
const knownHosts = path.join(os.tmpdir(), `gc-ssh-probe-${process.pid}.known`);
const SSH = ["-T", "-o", "StrictHostKeyChecking=accept-new", "-o", `UserKnownHostsFile=${knownHosts}`, "-o", "ServerAliveInterval=15", "-o", "ExitOnForwardFailure=yes", "-o", "IdentitiesOnly=yes", "-o", "IdentityFile=/dev/null"];
const TOOLS = {
  cloudflared: { cmd: CLOUDFLARED, argv: ["tunnel", "--no-autoupdate", "--config", emptyConfig, "--protocol", PROTOCOL, "--url", `http://127.0.0.1:${port}`],
    url: /https:\/\/[a-z0-9-]+\.trycloudflare\.com/, ready: /Registered tunnel connection/ },
  "localhost.run": { cmd: "ssh", argv: [...SSH, "-R", `80:127.0.0.1:${port}`, "nokey@localhost.run"], url: /https:\/\/[a-z0-9]+\.app\.lhr\.life/, ready: /\.app\.lhr\.life/ },
  pinggy: { cmd: "ssh", argv: [...SSH, "-p", "443", "-R", `0:127.0.0.1:${port}`, "a.pinggy.io"], url: /https:\/\/[a-z0-9-]+\.run\.pinggy-free\.link/, ready: /pinggy-free\.link/ },
};
const spec = TOOLS[TOOL];
if (!spec) throw new Error(`unknown --tool ${TOOL}`);
const child = spawn(spec.cmd, spec.argv, { stdio: ["ignore", "pipe", "pipe"] });
let logText = "";
const urlPromise = new Promise((resolve, reject) => {
  const onData = (chunk) => {
    logText += chunk.toString();
    const m = spec.url.exec(logText);
    if (m) resolve(m[0]);
  };
  child.stdout.on("data", onData); child.stderr.on("data", onData);
  child.on("exit", (code) => reject(new Error(`cloudflared exited ${code}`)));
  setTimeout(() => reject(new Error("no URL in 30 s")), 30_000);
});

async function teardown() {
  if (child.exitCode === null) {
    const t = Date.now();
    child.kill("SIGTERM");
    await Promise.race([new Promise((r) => child.once("exit", r)), sleep(8000)]);
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    report.teardown = { ...(report.teardown || {}), exitMs: Date.now() - t, exitCode: child.exitCode, signal: child.signalCode };
  }
  server.close();
  try { fs.unlinkSync(emptyConfig); } catch {}
  try { fs.unlinkSync(knownHosts); } catch {}
}

try {
  const url = await urlPromise;
  const host = new URL(url).host;
  report.urlShape = url.replace(/^https:\/\/[a-z0-9-]+/, "https://<random>");
  report.timeToUrlMs = Date.now() - t0;
  // Readiness: the URL is printed before the edge registers the connection,
  // and the DNS record appears seconds later. Querying the LAN resolver too
  // early caches NXDOMAIN (negative TTL) and the link looks dead for minutes,
  // so wait for registration, then check through 1.1.1.1 with --resolve and
  // only then let the system resolver see the name.
  while (!spec.ready.test(logText) && Date.now() - t0 < 30_000) await sleep(100);
  report.timeToRegisteredMs = Date.now() - t0;
  let reachable = null; let attempts = 0; let dnsAt = null;
  while (Date.now() - t0 < 90_000) {
    attempts++;
    let ip = "";
    try { ip = (await run("dig", ["+short", "@1.1.1.1", host])).trim().split("\n")[0]; } catch {}
    if (!ip) { await sleep(1000); continue; }
    dnsAt ??= Date.now() - t0;
    try {
      const out = await run("curl", ["-s", "-o", "/dev/null", "--resolve", `${host}:443:${ip}`, "-w", "%{http_code} %{http_version} %{time_connect} %{time_appconnect} %{time_total} %{ssl_verify_result}", "--max-time", "5", url + "/probe"]);
      const [code, httpVersion, connect, tls, total, verify] = out.trim().split(" ");
      if (code === "200") { reachable = { code: Number(code), httpVersion, connectS: Number(connect), tlsS: Number(tls), totalS: Number(total), certVerifyOk: verify === "0" }; break; }
    } catch {}
    await sleep(1000);
  }
  report.timeToPublicDnsMs = dnsAt;
  // give the system resolver a clean first lookup
  while (Date.now() - t0 < 90_000) {
    try { if ((await run("dig", ["+short", host])).trim()) break; } catch {}
    await sleep(1000);
  }
  report.timeToReachableMs = Date.now() - t0;
  report.reachAttempts = attempts;
  report.https = reachable;
  if (!reachable) throw new Error("public URL never answered");
  // steady-state HTTPS timings
  const https = [];
  for (let i = 0; i < 10; i++) {
    const out = await run("curl", ["-s", "-o", "/dev/null", "-w", "%{time_total}", "--max-time", "5", url + "/probe"]);
    https.push(Number(out) * 1000);
  }
  https.sort((a, b) => a - b);
  report.httpsColdRequestMs = { min: +https[0].toFixed(1), p50: +https[5].toFixed(1), max: +https.at(-1).toFixed(1), note: "new TLS connection per request" };
  // WebSocket RTT through the tunnel
  const rtts = [];
  await new Promise((resolve, reject) => {
    const tOpen = performance.now();
    const ws = new WebSocket(`wss://${host}/ws`);
    const fail = setTimeout(() => reject(new Error("ws open timeout")), 10_000);
    let sent = 0;
    const next = () => { sent++; ws.send(JSON.stringify({ i: sent, t: performance.now() })); };
    ws.onopen = () => { clearTimeout(fail); report.wsOpenMs = +(performance.now() - tOpen).toFixed(1); next(); };
    ws.onerror = (e) => reject(new Error("ws error " + (e.message ?? "")));
    ws.onmessage = (m) => {
      rtts.push(performance.now() - JSON.parse(m.data).t);
      if (sent < COUNT) return setTimeout(next, 20);
      ws.close(); resolve();
    };
  });
  rtts.sort((a, b) => a - b);
  const q = (p) => +rtts[Math.min(rtts.length - 1, Math.floor(p * rtts.length))].toFixed(1);
  report.websocket = { supported: true, scheme: "wss", samples: rtts.length, minMs: q(0), p50Ms: q(0.5), p95Ms: q(0.95), maxMs: q(1),
    note: "Mac -> Cloudflare edge -> back to this Mac's cloudflared -> origin. A phone away from home pays phone->edge instead of Mac->edge on the first leg." };
  report.edgeColo = (/location=([a-z0-9]+)/i.exec(logText) || [])[1] || null;
  report.connections = (logText.match(/Registered tunnel connection/g) || []).length;
  report.originSaw = seen.slice(0, 3).concat(seen.filter((s) => s.upgrade).slice(0, 1)).map((s) => ({ ...s, host: s.host === host ? "<tunnel-host>" : s.host, origin: s.origin && s.origin.includes(host) ? "https://<tunnel-host>" : s.origin }));
  await teardown();
  // after teardown: does the link still answer?
  await sleep(1500);
  try {
    const out = await run("curl", ["-s", "-o", "/dev/null", "-w", "%{http_code}", "--max-time", "8", url + "/probe"]);
    report.teardown.urlAfterStopHttp = Number(out);
  } catch (e) { report.teardown.urlAfterStopHttp = `curl-failed:${e.status}`; }
  try { await run("pgrep", ["-f", `127.0.0.1:${port}`]); report.teardown.leftoverProcess = true; } catch { report.teardown.leftoverProcess = false; }
  report.outcome = "ok";
} catch (error) {
  report.outcome = "failed"; report.error = error.message; report.logTail = logText.slice(-1500).replace(/https:\/\/[a-z0-9.-]+/g, "<url>");
  await teardown();
}
report.finishedAt = new Date().toISOString();
const text = JSON.stringify(report, null, 2);
if (args.out) fs.writeFileSync(args.out, text + "\n");
console.log(text);
process.exit(0);
