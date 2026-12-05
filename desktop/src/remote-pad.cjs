// Remote phone pad, desktop side (main process). One session at a time:
// click -> pad server on loopback -> cloudflared quick tunnel -> QR code with
// https://<name>.trycloudflare.com/#t=<one-time token>. Nothing listens and
// nothing is public until start() is called from a user click; stop() runs on
// close, disconnect, game exit, expiry, idle, tunnel loss and app quit.
// Input goes to `sink(button, down)`, which main.cjs points at the player
// window, so the phone uses the overlay's own adapter.press() mapping.
'use strict';

const os = require('node:os');
const path = require('node:path');
const { resolveControllerModule } = require('./bundle-paths.cjs');
const { createPadSession } = require(resolveControllerModule('pad-session.cjs'));
const { createPadServer, READY_PATH, READY_HEADER } = require(resolveControllerModule('pad-server.cjs'));
const { profileFor } = require(resolveControllerModule('pad-input.cjs'));
const { createQuickTunnel, findCloudflared, reapStaleTunnel } = require(resolveControllerModule('tunnel.cjs'));
const qr = require(resolveControllerModule('qr.cjs'));

const TICK_MS = 1000;

function chooseLanIp(interfaces = os.networkInterfaces()) {
  const list = [];
  for (const items of Object.values(interfaces)) for (const item of items || []) if (!item.internal && item.family === 'IPv4') list.push(item.address);
  return list.find((ip) => /^192\.168\./.test(ip)) || list.find((ip) => /^10\.|^172\.(1[6-9]|2\d|3[01])\./.test(ip)) || null;
}

// Kill switch: KITTY_PHONE_TUNNEL=0 keeps the pad on the local network only.
function tunnelAllowed(env = process.env) {
  return !['0', 'false', 'off', 'no'].includes(String(env.KITTY_PHONE_TUNNEL ?? '').trim().toLowerCase());
}

function createRemotePad({
  userDataPath = os.tmpdir(),
  env = process.env,
  tunnelFactory = createQuickTunnel,
  serverFactory = createPadServer,
  sessionFactory = createPadSession,
  cloudflaredPath = findCloudflared({ env }),
  lanIpProvider = chooseLanIp,
  sessionOptions = {},
  now = Date.now,
  log = () => {},
} = {}) {
  const pidFile = path.join(userDataPath, 'kitty-pad-tunnel.pid');
  reapStaleTunnel(pidFile);
  let current = null;
  let generation = 0;

  function capabilities() {
    return {
      tunnel: tunnelAllowed(env) && Boolean(cloudflaredPath),
      tunnelDisabled: !tunnelAllowed(env),
      cloudflared: Boolean(cloudflaredPath),
      lan: Boolean(lanIpProvider()),
      defaultMode: tunnelAllowed(env) && cloudflaredPath ? 'tunnel' : 'lan',
    };
  }

  function snapshot() {
    if (!current) return { state: 'stopped' };
    const s = current;
    return {
      state: s.state, mode: s.mode, public: s.mode === 'tunnel', url: s.joinUrl ? s.origin : null,
      joinUrl: s.joinUrl, qrSvg: s.qrSvg, expiresAt: s.session.expiresAt, device: s.session.device,
      profile: s.profile.id, playerUrl: s.playerUrl, reason: s.reason, inputs: s.inputs,
      timings: s.timings || null, error: s.error || null,
    };
  }
  function emit() { current?.onStatus?.(snapshot()); }

  async function stop(reason = 'closed') {
    const s = current;
    if (!s) return snapshot();
    current = null;
    clearInterval(s.timer);
    s.state = 'stopped';
    s.reason = reason;
    s.session.close(reason);
    const finalStatus = { state: 'stopped', reason, mode: s.mode };
    try { s.server.kick(); } catch { /* already closed */ }
    await Promise.allSettled([s.tunnel?.stop(), s.server.close()]);
    s.onStatus?.(finalStatus);
    log(`pad stopped: ${reason}`);
    return finalStatus;
  }

  async function start({ playerUrl, platform, mode, sink, onStatus } = {}) {
    if (typeof sink !== 'function') throw new TypeError('sink is required');
    await stop('replaced');
    const caps = capabilities();
    const chosen = mode || caps.defaultMode;
    if (chosen === 'tunnel' && !caps.tunnel) {
      throw new Error(caps.tunnelDisabled ? 'The internet link is turned off (KITTY_PHONE_TUNNEL=0). Use the local network.' : 'cloudflared is not installed, so Kitty cannot make an internet link. Use the local network, or install cloudflared.');
    }
    const lanIp = chosen === 'lan' ? lanIpProvider() : null;
    if (chosen === 'lan' && !lanIp) throw new Error('This computer has no local network address.');
    const myGeneration = ++generation;
    const session = sessionFactory({ ...sessionOptions, now });
    const profile = profileFor(platform);
    const s = {
      state: 'starting', mode: chosen, session, profile, playerUrl, onStatus, reason: null,
      origin: null, joinUrl: null, qrSvg: null, tunnel: null, server: null, timer: null, inputs: 0,
    };
    s.server = serverFactory({
      session, profile, mode: chosen, lanIp,
      onEvent: (event) => onServerEvent(s, sink, event),
    });
    current = s;
    emit();
    try {
      const port = await s.server.listen();
      if (chosen === 'tunnel') {
        s.tunnel = tunnelFactory({
          port, cloudflaredPath, pidFile, readyPath: READY_PATH, readyHeader: READY_HEADER,
          onHost: (host) => s.server.setPublicHost(host), log,
        });
        s.tunnel.onExit(({ unexpected }) => { if (unexpected && current === s) stop('tunnel-lost'); });
        const info = await s.tunnel.start();
        s.timings = info.timings;
      }
      if (current !== s || generation !== myGeneration) throw new Error('cancelled');
      s.origin = s.server.origin;
      s.joinUrl = `${s.origin}/#t=${session.token}`;
      s.qrSvg = qr.svg(s.joinUrl, { margin: 4, scale: 6, dark: '#1f2430', light: '#ffffff' });
      s.state = 'waiting';
      s.timer = setInterval(() => {
        const reason = session.tick();
        if (reason && current === s) stop(reason); else emit();
      }, TICK_MS);
      s.timer.unref?.();
      emit();
      return snapshot();
    } catch (error) {
      if (current === s) {
        s.error = error.message;
        await stop('error');
      }
      throw error;
    }
  }

  function onServerEvent(s, sink, event) {
    if (current !== s) return;
    if (event.type === 'joined') { s.state = 'joined'; emit(); }
    if (event.type === 'connected') { s.state = 'connected'; emit(); }
    if (event.type === 'disconnected') { s.state = 'reconnecting'; emit(); }
    if (event.type === 'closed') stop(event.reason || 'closed');
    if (event.type === 'input') {
      s.inputs++;
      try { sink(event.b, event.down, event); } catch (error) { log(`sink error: ${error.message}`); }
    }
  }

  return Object.freeze({
    start, stop, capabilities,
    status: snapshot,
    disconnect: () => stop('disconnected-by-user'),
    get active() { return Boolean(current); },
    get playerUrl() { return current?.playerUrl ?? null; },
  });
}

module.exports = { createRemotePad, chooseLanIp, tunnelAllowed };
