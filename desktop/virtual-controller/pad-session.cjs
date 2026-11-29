// Invite and guest-slot rules for the remote phone pad. Pure state, no I/O,
// so every rule is unit-tested with a fake clock:
//  - one random one-time invite token (24 bytes, base64url), carried only in
//    the URL fragment, so it never reaches Cloudflare or any server log;
//  - the invite expires (default 10 min) if nobody joins;
//  - exactly one guest: the token is burnt when redeemed;
//  - a bounded number of wrong tokens burns the invite for good;
//  - the joined guest gets a separate session id for its WebSocket and may
//    reconnect with it within a short grace window, nobody else can;
//  - an idle guest or a guest gone past the grace window ends the session.
'use strict';

const crypto = require('node:crypto');

const DEFAULTS = Object.freeze({
  inviteTtlMs: 10 * 60 * 1000,
  idleMs: 15 * 60 * 1000,
  reconnectGraceMs: 60 * 1000,
  maxFailures: 8,
});

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || !a.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

function sanitizeDevice(value) {
  const text = String(value ?? '').replace(/[^\p{L}\p{N} .,:()/_+·-]/gu, '').trim().slice(0, 48);
  return text || 'Phone';
}

function createPadSession(options = {}) {
  const cfg = { ...DEFAULTS, ...options };
  const now = cfg.now || Date.now;
  const random = cfg.randomBytes || crypto.randomBytes;
  const token = random(24).toString('base64url');
  const createdAt = now();
  const expiresAt = createdAt + cfg.inviteTtlMs;
  let state = 'waiting'; // waiting -> joined -> closed
  let closeReason = null;
  let failures = 0;
  let sessionId = null;
  let device = null;
  let attached = false;
  let detachedAt = null;
  let lastActivity = createdAt;

  function close(reason) {
    if (state === 'closed') return false;
    state = 'closed';
    closeReason = reason;
    return true;
  }

  function fail(status, error) {
    failures++;
    if (failures >= cfg.maxFailures && state === 'waiting') close('too-many-attempts');
    return { ok: false, status, error };
  }

  function redeem(offered, deviceHint) {
    if (state === 'closed') return { ok: false, status: 410, error: 'This link has ended. Ask for a new one.' };
    if (state === 'joined') return { ok: false, status: 409, error: 'A phone is already connected.' };
    if (now() > expiresAt) { close('invite-expired'); return { ok: false, status: 410, error: 'This link expired. Ask for a new one.' }; }
    if (!safeEqual(offered, token)) return fail(401, 'This link is not valid.');
    state = 'joined';
    sessionId = random(18).toString('base64url');
    device = sanitizeDevice(deviceHint);
    lastActivity = now();
    detachedAt = now(); // must open the socket within the grace window
    return { ok: true, sessionId, device };
  }

  function authorizeSocket(offered) {
    if (state !== 'joined') return { ok: false, status: state === 'closed' ? 410 : 403 };
    if (!safeEqual(offered, sessionId)) return { ok: false, status: 403 };
    return { ok: true, replaces: attached };
  }

  function attach() { attached = true; detachedAt = null; lastActivity = now(); }
  function detach() { attached = false; detachedAt = now(); }
  function touch() { lastActivity = now(); }

  // Returns the reason the session must end now, or null.
  function tick() {
    if (state === 'closed') return closeReason;
    const t = now();
    if (state === 'waiting' && t > expiresAt) { close('invite-expired'); return closeReason; }
    if (state === 'joined' && !attached && detachedAt !== null && t - detachedAt > cfg.reconnectGraceMs) { close('guest-left'); return closeReason; }
    if (state === 'joined' && t - lastActivity > cfg.idleMs) { close('idle'); return closeReason; }
    return null;
  }

  return {
    get token() { return token; },
    get state() { return state; },
    get closeReason() { return closeReason; },
    get device() { return device; },
    get attached() { return attached; },
    get failures() { return failures; },
    createdAt, expiresAt,
    redeem, authorizeSocket, attach, detach, touch, tick, close,
  };
}

module.exports = { createPadSession, sanitizeDevice, DEFAULTS };
