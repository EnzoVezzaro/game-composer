/* Phone-pad dialog in the Kitty window. Shows the QR code (generated locally
   by the main process, shown as a data: image), the link, a plain "this link
   is public" notice, waiting / connected: <device> states, a countdown, and
   Disconnect. Closing the dialog ends the session and the tunnel. */
(function (root) {
  'use strict';

  var REASONS = {
    'closed': 'You closed the controller.',
    'disconnected-by-user': 'You disconnected the phone.',
    'invite-expired': 'The link expired before a phone joined.',
    'idle': 'No buttons were pressed for a while, so Kitty closed the link.',
    'guest-left': 'The phone left and did not come back.',
    'game-exit': 'The game window closed.',
    'tunnel-lost': 'The internet link dropped.',
    'too-many-attempts': 'Too many wrong codes were tried, so Kitty closed the link.',
    'window-closed': 'The Kitty window closed.',
    'replaced': 'A new link replaced this one.',
    'error': 'The link could not be created.',
  };

  function create(options) {
    var desktop = options.desktop;
    var doc = options.document || root.document;
    var layer = null;
    var els = {};
    var target = null;
    var status = { state: 'stopped' };
    var countdown = null;
    var opener = null;
    var caps = null;

    function h(tag, attrs, children) {
      var node = doc.createElement(tag);
      Object.keys(attrs || {}).forEach(function (key) {
        if (key === 'text') node.textContent = attrs[key];
        else if (key === 'className') node.className = attrs[key];
        else if (key === 'hidden') node.hidden = Boolean(attrs[key]);
        else node.setAttribute(key, attrs[key]);
      });
      (children || []).forEach(function (child) { node.appendChild(child); });
      return node;
    }

    function build() {
      els.title = h('h2', { id: 'phone-pad-title', text: 'Phone controller' });
      els.badge = h('span', { className: 'pad-badge', id: 'phone-pad-badge', hidden: true });
      els.close = h('button', { className: 'button ghost pad-close', type: 'button', id: 'phone-pad-close', 'aria-label': 'Close and stop sharing', text: 'Close' });
      els.lede = h('p', { className: 'pad-lede', id: 'phone-pad-lede' });
      els.qr = h('img', { className: 'pad-qr', id: 'phone-pad-qr', alt: 'QR code for the phone controller link', width: '240', height: '240', hidden: true });
      els.link = h('code', { className: 'pad-link', id: 'phone-pad-link' });
      els.copy = h('button', { className: 'button', type: 'button', id: 'phone-pad-copy', text: 'Copy link' });
      els.linkRow = h('div', { className: 'pad-link-row', hidden: true }, [els.link, els.copy]);
      els.state = h('p', { className: 'pad-state', id: 'phone-pad-state', role: 'status', 'aria-live': 'polite' });
      els.warn = h('p', { className: 'pad-warn', id: 'phone-pad-warn', hidden: true });
      els.start = h('button', { className: 'button primary', type: 'button', id: 'phone-pad-start', text: 'Create internet link' });
      els.lan = h('button', { className: 'button', type: 'button', id: 'phone-pad-lan', text: 'Use local network' });
      els.disconnect = h('button', { className: 'button danger solid', type: 'button', id: 'phone-pad-disconnect', text: 'Disconnect', hidden: true });
      var head = h('div', { className: 'pad-head' }, [els.title, els.badge, els.close]);
      var actions = h('div', { className: 'toolbar pad-actions' }, [els.lan, els.start, els.disconnect]);
      var card = h('div', { className: 'confirm phone-pad', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'phone-pad-title', 'aria-describedby': 'phone-pad-lede' },
        [head, els.lede, els.qr, els.linkRow, els.state, els.warn, actions]);
      layer = h('div', { className: 'confirm-layer', id: 'phone-pad-layer', hidden: true }, [card]);
      doc.body.appendChild(layer);
      els.close.addEventListener('click', function () { close(); });
      els.start.addEventListener('click', function () { begin('tunnel'); });
      els.lan.addEventListener('click', function () { begin('lan'); });
      els.disconnect.addEventListener('click', function () { desktop.disconnectPhonePad(); });
      els.copy.addEventListener('click', function () {
        if (status.joinUrl && root.navigator && root.navigator.clipboard) root.navigator.clipboard.writeText(status.joinUrl).catch(function () {});
        els.copy.textContent = 'Copied';
        setTimeout(function () { els.copy.textContent = 'Copy link'; }, 1500);
      });
      layer.addEventListener('keydown', function (event) { if (event.key === 'Escape') close(); });
    }

    function svgDataUrl(svg) {
      return 'data:image/svg+xml;base64,' + root.btoa(unescape(encodeURIComponent(svg)));
    }
    function remaining(ms) {
      var s = Math.max(0, Math.round(ms / 1000));
      return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    }

    function render() {
      if (!layer) return;
      var st = status.state;
      var live = st === 'waiting' || st === 'joined' || st === 'connected' || st === 'reconnecting';
      var isPublic = Boolean(status.public);
      els.badge.hidden = !live;
      els.badge.textContent = isPublic ? 'Public link' : 'Local network';
      els.badge.dataset.kind = isPublic ? 'public' : 'lan';
      els.qr.hidden = !(st === 'waiting' && status.qrSvg);
      if (status.qrSvg && els.qr.dataset.for !== status.joinUrl) { els.qr.src = svgDataUrl(status.qrSvg); els.qr.dataset.for = status.joinUrl; }
      els.linkRow.hidden = st !== 'waiting';
      els.link.textContent = status.joinUrl || '';
      els.start.hidden = live || st === 'starting' || (caps && !caps.tunnel);
      els.lan.hidden = live || st === 'starting' || (caps && !caps.lan);
      els.disconnect.hidden = !live;
      els.disconnect.textContent = st === 'waiting' ? 'Stop sharing' : 'Disconnect';
      els.warn.hidden = !(live && isPublic);
      els.warn.textContent = 'Anyone with this link can press buttons in your game until a phone joins. It opens nothing else on this computer: no files, no game data. It ends when you close this window.';
      if (st === 'idle') {
        els.lede.textContent = caps && !caps.tunnel
          ? (caps.tunnelDisabled ? 'The internet link is turned off on this computer. A phone on the same Wi-Fi can still join.' : 'cloudflared is not installed, so Kitty can only make a local-network link.')
          : 'Play from your phone, even away from your Wi-Fi. Kitty makes a temporary link through a free Cloudflare tunnel (no account). Nothing is shared until you choose.';
        els.state.textContent = '';
      } else if (st === 'starting') {
        els.lede.textContent = status.mode === 'lan' ? 'Opening a link on your local network…' : 'Opening a temporary internet link… this takes about ten seconds.';
        els.state.textContent = 'Starting…';
      } else if (st === 'waiting') {
        els.lede.textContent = status.mode === 'lan' ? 'Scan with a phone on the same Wi-Fi.' : 'Scan with your phone camera. It works on mobile data too.';
        els.state.textContent = 'Waiting for phone… link expires in ' + remaining(status.expiresAt - Date.now());
      } else if (st === 'joined') {
        els.lede.textContent = 'A phone opened the link.';
        els.state.textContent = 'Connecting: ' + (status.device || 'phone') + '…';
      } else if (st === 'connected') {
        els.lede.textContent = 'Your phone is the controller now. Keep this window open while you play.';
        els.state.textContent = 'Connected: ' + (status.device || 'phone') + (status.inputs ? ' · ' + status.inputs + ' presses' : '');
      } else if (st === 'reconnecting') {
        els.lede.textContent = 'The phone dropped. It can rejoin by itself for one minute.';
        els.state.textContent = 'Waiting for ' + (status.device || 'the phone') + ' to come back…';
      } else {
        els.lede.textContent = status.error ? status.error : (REASONS[status.reason] || 'The controller link is closed.');
        els.state.textContent = 'Link closed. Nothing is shared now.';
      }
      els.qr.dataset.state = st;
      layer.dataset.state = st;
    }

    function begin(mode) {
      if (!target) return;
      status = { state: 'starting', mode: mode };
      render();
      desktop.startPhonePad(target.url, { platform: target.platform, mode: mode }).then(function (snapshot) {
        if (snapshot && snapshot.state) status = snapshot;
        render();
      }).catch(function (error) {
        status = { state: 'stopped', reason: 'error', error: String((error && error.message) || error).replace(/^Error invoking remote method '[^']+': (Error: )?/, '') };
        render();
      });
    }

    function open(request) {
      if (!layer) build();
      target = { url: request.url, platform: request.platform || null };
      opener = doc.activeElement;
      layer.hidden = false;
      status = { state: 'idle' };
      render();
      clearInterval(countdown);
      countdown = setInterval(function () { if (status.state === 'waiting') render(); }, 1000);
      var ready = desktop.phonePadCapabilities ? desktop.phonePadCapabilities() : Promise.resolve(null);
      return ready.then(function (value) {
        caps = value;
        render();
        // A click on Kitty's own Phone controller action starts at once; a
        // request from inside the player window waits for a click here.
        if (request.autoStart && caps) begin(caps.defaultMode);
        else els.start.focus();
      });
    }

    function close() {
      if (!layer || layer.hidden) return;
      layer.hidden = true;
      clearInterval(countdown);
      status = { state: 'stopped', reason: 'closed' };
      // Always stop: a start may still be in flight when the dialog closes.
      desktop.stopPhonePad().catch(function () {});
      if (opener && typeof opener.focus === 'function') opener.focus();
    }

    desktop.onPhonePadStatus && desktop.onPhonePadStatus(function (next) {
      if (!layer || layer.hidden || !next) return;
      if (next.state === 'stopped' && status.state === 'starting') return; // the start() promise reports it
      status = next;
      render();
    });
    desktop.onPhonePadRequest && desktop.onPhonePadRequest(function (request) {
      if (request && request.url) open({ url: request.url, platform: request.platform, autoStart: false });
    });

    return { open: open, close: close, get status() { return status; } };
  }

  root.KittyPhonePad = { create: create };
})(typeof window !== 'undefined' ? window : globalThis);
