/* Kitty Pad — phone side. Redeems the one-time invite from the URL fragment,
   then sends button edges over one same-origin WebSocket. Multitouch: every
   pointer is hit-tested on move, so a thumb can slide across the D-pad or
   from B to A; the union of all pointers is the pressed set. */
(function () {
  'use strict';
  var PROTOCOL = 'kitty.pad.v1';
  var STORE = 'kitty.pad.session';
  var doc = document;
  var body = doc.body;
  var statusEl = doc.getElementById('status');
  var latencyEl = doc.getElementById('latency');
  var reconnectBtn = doc.getElementById('reconnect');
  var pad = doc.getElementById('pad');
  var dpad = doc.getElementById('dpad');
  var notice = doc.getElementById('notice');

  var allowed = ['UP', 'DOWN', 'LEFT', 'RIGHT', 'A', 'B', 'SELECT', 'START'];
  var socket = null;
  var sessionId = null;
  var pointers = new Map(); // pointerId -> Set(button)
  var pressed = new Set();
  var seq = 0;
  var pingId = 0;
  var pings = new Map();
  var rtt = null;
  var samples = [];
  var retry = 0;
  var retryTimer = null;
  var pingTimer = null;
  var ended = false;
  var wakeLock = null;

  function setState(state, text) {
    body.dataset.state = state;
    statusEl.textContent = text;
    reconnectBtn.hidden = !(state === 'reconnecting' || state === 'error');
  }
  function end(title, text) {
    ended = true;
    clearTimeout(retryTimer);
    clearInterval(pingTimer);
    setState('ended', title);
    doc.getElementById('notice-title').textContent = title;
    doc.getElementById('notice-body').textContent = text;
    notice.hidden = false;
    try { sessionStorage.removeItem(STORE); } catch (e) { /* private mode */ }
  }

  function deviceName() {
    var ua = navigator.userAgent || '';
    var os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android'
      : /Macintosh/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'Phone';
    var browser = /CriOS|Chrome\//.test(ua) ? 'Chrome' : /FxiOS|Firefox\//.test(ua) ? 'Firefox'
      : /EdgA?\//.test(ua) ? 'Edge' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
    return os + ' · ' + browser;
  }

  function applyProfile(buttons) {
    allowed = buttons.slice();
    body.dataset.face = allowed.indexOf('X') >= 0 ? '4' : '2';
    body.dataset.shoulders = allowed.indexOf('L') >= 0 ? 'true' : 'false';
  }

  // ---- join + socket -----------------------------------------------------
  function readInvite() {
    var hash = location.hash.replace(/^#/, '');
    var params = new URLSearchParams(hash);
    var token = params.get('t');
    // Drop the token from the address bar and history straight away.
    if (hash) history.replaceState(null, '', location.pathname);
    return token;
  }

  function join(token) {
    setState('joining', 'Joining…');
    return fetch('/join', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'omit', cache: 'no-store',
      body: JSON.stringify({ token: token, device: deviceName() }),
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) throw Object.assign(new Error(data.error || 'Could not join.'), { status: res.status });
        return data;
      });
    });
  }

  function connect() {
    if (ended || !sessionId) return;
    clearTimeout(retryTimer);
    var url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws?s=' + encodeURIComponent(sessionId);
    var ws;
    try { ws = new WebSocket(url, PROTOCOL); } catch (e) { scheduleRetry(); return; }
    socket = ws;
    ws.onopen = function () {
      retry = 0;
      setState('connected', 'Connected');
      clearInterval(pingTimer);
      pingTimer = setInterval(ping, 1000);
      ping();
      keepAwake();
    };
    ws.onmessage = function (event) {
      var msg; try { msg = JSON.parse(event.data); } catch (e) { return; }
      if (msg.t === 'welcome' && Array.isArray(msg.buttons)) applyProfile(msg.buttons);
      if (msg.t === 'pong' && pings.has(msg.id)) {
        var sample = performance.now() - pings.get(msg.id);
        pings.delete(msg.id);
        samples.push(Math.round(sample * 10) / 10);
        if (samples.length > 120) samples.shift();
        rtt = rtt === null ? sample : rtt * 0.7 + sample * 0.3;
        showLatency();
      }
      if (msg.t === 'bye') end('Disconnected', 'Kitty ended this controller session. Scan a new code to play again.');
    };
    ws.onclose = function (event) {
      if (socket === ws) socket = null;
      clearInterval(pingTimer);
      releaseAllLocal();
      if (ended) return;
      if (event.code === 4001 || event.code === 4002) { end('Disconnected', 'Kitty ended this controller session. Scan a new code to play again.'); return; }
      scheduleRetry();
    };
  }

  function scheduleRetry() {
    if (ended) return;
    retry++;
    if (retry > 8) { setState('error', 'Lost connection'); return; }
    setState('reconnecting', 'Reconnecting…');
    retryTimer = setTimeout(connect, Math.min(4000, 300 * Math.pow(1.7, retry)));
  }

  function send(msg) {
    if (socket && socket.readyState === 1) { socket.send(JSON.stringify(msg)); return true; }
    return false;
  }
  function ping() {
    pingId++;
    pings.set(pingId, performance.now());
    if (pings.size > 10) pings.delete(pings.keys().next().value);
    send({ t: 'ping', id: pingId });
  }
  function showLatency() {
    var ms = Math.round(rtt);
    latencyEl.textContent = ms + ' ms';
    latencyEl.dataset.level = ms < 80 ? 'good' : ms < 160 ? 'ok' : 'bad';
  }
  function keepAwake() {
    try {
      if (navigator.wakeLock && !wakeLock) {
        navigator.wakeLock.request('screen').then(function (lock) {
          wakeLock = lock;
          lock.addEventListener('release', function () { wakeLock = null; });
        }).catch(function () {});
      }
    } catch (e) { /* not supported */ }
  }

  // ---- input -------------------------------------------------------------
  function dpadButtons(x, y) {
    var r = dpad.getBoundingClientRect();
    var dx = (x - (r.left + r.width / 2)) / (r.width / 2);
    var dy = (y - (r.top + r.height / 2)) / (r.height / 2);
    var out = [];
    if (Math.abs(dx) > 1.25 || Math.abs(dy) > 1.25) return out;
    if (Math.hypot(dx, dy) < 0.18) return out; // dead zone in the hub
    if (dy < -0.38) out.push('UP');
    if (dy > 0.38) out.push('DOWN');
    if (dx < -0.38) out.push('LEFT');
    if (dx > 0.38) out.push('RIGHT');
    return out;
  }
  function hit(x, y) {
    var set = new Set();
    var node = doc.elementFromPoint(x, y);
    var target = node && node.closest ? node.closest('[data-button]') : null;
    if (target && allowed.indexOf(target.dataset.button) >= 0) set.add(target.dataset.button);
    else dpadButtons(x, y).forEach(function (b) { set.add(b); });
    return set;
  }
  function sync() {
    var wanted = new Set();
    pointers.forEach(function (set) { set.forEach(function (b) { wanted.add(b); }); });
    wanted.forEach(function (b) {
      if (!pressed.has(b)) {
        pressed.add(b);
        send({ t: 'down', b: b, n: ++seq });
        if (navigator.vibrate) { try { navigator.vibrate(12); } catch (e) { /* blocked */ } }
      }
    });
    pressed.forEach(function (b) {
      if (!wanted.has(b)) { pressed.delete(b); send({ t: 'up', b: b, n: ++seq }); }
    });
    paint();
  }
  function paint() {
    var nodes = doc.querySelectorAll('[data-button], [data-dir]');
    for (var i = 0; i < nodes.length; i++) {
      var name = nodes[i].dataset.button || nodes[i].dataset.dir;
      nodes[i].dataset.pressed = String(pressed.has(name));
    }
  }
  function releaseAllLocal() {
    pointers.clear();
    pressed.clear();
    paint();
  }
  function onPointer(event) {
    if (event.type === 'pointerdown') { try { pad.setPointerCapture(event.pointerId); } catch (e) { /* ok */ } }
    if (event.type === 'pointerup' || event.type === 'pointercancel') pointers.delete(event.pointerId);
    else if (event.type === 'pointerdown' || pointers.has(event.pointerId)) pointers.set(event.pointerId, hit(event.clientX, event.clientY));
    event.preventDefault();
    sync();
  }
  ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'].forEach(function (type) {
    pad.addEventListener(type, onPointer, { passive: false });
  });
  doc.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  // WebKit can still zoom over the page background. Cancel the native gesture
  // or the second nearby tap while leaving single taps (e.g. Reconnect) alone.
  var lastTap = null;
  doc.addEventListener('touchend', function (e) {
    if (e.touches.length || e.changedTouches.length !== 1) { lastTap = null; return; }
    var touch = e.changedTouches[0];
    if (lastTap && e.timeStamp - lastTap.time < 400 &&
        Math.hypot(touch.clientX - lastTap.x, touch.clientY - lastTap.y) < 36) e.preventDefault();
    lastTap = { time: e.timeStamp, x: touch.clientX, y: touch.clientY };
  }, { passive: false });
  ['touchstart', 'touchmove'].forEach(function (type) {
    doc.addEventListener(type, function (e) {
      if (e.touches.length > 1) { lastTap = null; e.preventDefault(); }
    }, { passive: false });
  });
  ['gesturestart', 'gesturechange'].forEach(function (type) {
    doc.addEventListener(type, function (e) { e.preventDefault(); }, { passive: false });
  });

  function letGo() { pointers.clear(); sync(); send({ t: 'release' }); }
  doc.addEventListener('visibilitychange', function () {
    if (doc.visibilityState === 'hidden') letGo();
    else if (!socket && !ended) connect();
    if (doc.visibilityState === 'visible') keepAwake();
  });
  window.addEventListener('pagehide', letGo);
  window.addEventListener('blur', letGo);
  reconnectBtn.addEventListener('click', function () { retry = 0; connect(); });

  // ---- boot --------------------------------------------------------------
  applyProfile(allowed);
  var token = readInvite();
  try { sessionId = sessionStorage.getItem(STORE); } catch (e) { sessionId = null; }
  if (token) {
    join(token).then(function (data) {
      sessionId = data.session;
      try { sessionStorage.setItem(STORE, sessionId); } catch (e) { /* private mode: no reload resume */ }
      if (Array.isArray(data.buttons)) applyProfile(data.buttons);
      connect();
    }).catch(function (error) {
      if (sessionId) { connect(); return; }
      end(error.status === 409 ? 'Already in use' : 'Link not valid', error.message);
    });
  } else if (sessionId) {
    connect();
  } else {
    end('Scan the code in Kitty', 'Open Kitty, choose Phone controller, and scan the new code with this phone.');
  }

  window.__KITTY_PAD__ = { // test and diagnostics hook, no secrets
    get state() { return body.dataset.state; },
    get rtt() { return rtt; },
    get rttSamples() { return samples.slice(); },
    get pressed() { return Array.from(pressed); },
  };
})();
