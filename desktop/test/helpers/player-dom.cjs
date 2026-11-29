// Minimal DOM/VM harness for the generated Kitty player shell. Shared by the
// desktop overlay tests so every player page is exercised through the same
// inline script the browser runs.
const vm = require('node:vm');

function element(id, tagName = 'DIV') {
  return {
    id, tagName, textContent: '', hidden: false, disabled: false, value: '1',
    dataset: {}, attrs: {}, listeners: {}, children: [], style: {}, blurs: 0,
    setAttribute(key, value) { this.attrs[key] = String(value); },
    getAttribute(key) { return this.attrs[key] ?? null; },
    addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); },
    removeEventListener() {},
    appendChild(child) { this.children.push(child); child.parentNode = this; return child; },
    querySelector(selector) {
      const match = /\[data-button="([^"]+)"\]/.exec(selector);
      if (match) return this.children.find((child) => child.dataset.button === match[1]) || null;
      if (selector === 'canvas') return this.children.find((child) => child.tagName === 'CANVAS') || null;
      return this.children.find((child) => child.tagName === selector.toUpperCase()) || null;
    },
    blur() { this.blurs += 1; },
    focus() {},
    click() { (this.listeners.click || []).forEach((fn) => fn({ preventDefault() {} })); },
    insertBefore() {},
    toDataURL() { return 'data:image/png;base64,'; },
  };
}

function harness(options = {}) {
  const ids = options.ids || [
    'screen', 'controls', 'toggle-controls', 'hidden-hint', 'status', 'slot', 'volume',
    'start', 'reset', 'save', 'load', 'mute', 'fullscreen', 'screenshot', 'speed', 'help',
    'phone-controller', 'virtual-pad', 'keymap', 'gamepad-status',
  ];
  const elements = new Map(ids.map((id) => [id, element(id, id === 'screen' ? 'CANVAS' : 'DIV')]));
  elements.get('keymap').hidden = true;
  const listeners = {};
  const frames = [];
  const timers = [];
  const socketSends = [];
  const sockets = [];
  const document = {
    body: element('body', 'BODY'),
    documentElement: element('html', 'HTML'),
    activeElement: null,
    fullscreenElement: null,
    getElementById: (id) => elements.get(id) || null,
    createElement: (tag) => element('', String(tag).toUpperCase()),
    createTextNode: (text) => ({ textContent: text }),
    querySelector: (selector) => elements.get(selector.replace(/^#/, '')) || null,
    addEventListener: (type, fn) => { (listeners[`doc:${type}`] ||= []).push(fn); },
  };
  const window = {
    document,
    innerWidth: options.width || 1024,
    innerHeight: options.height || 960,
    location: { host: '127.0.0.1:49153', search: '' },
    navigator: { language: options.language || 'en-US', getGamepads: () => options.gamepads || [] },
    addEventListener: (type, fn) => { (listeners[type] ||= []).push(fn); },
    removeEventListener: () => {},
    requestAnimationFrame: (fn) => { frames.push(fn); return frames.length; },
    setTimeout: (fn) => { timers.push(fn); return fn; },
    clearTimeout: () => {},
    AudioContext: class {
      constructor() { this.state = 'running'; this.sampleRateIn = 48000; this.currentTime = 0; }
      resume() {} suspend() {} createBuffer() { return { getChannelData: () => new Float32Array(2), duration: 0.01 }; }
      createBufferSource() { return { connect() {}, start() {} }; }
    },
    WebSocket: class {
      static OPEN = 1;
      constructor(url, protocol) { this.url = url; this.protocol = protocol; this.readyState = 1; sockets.push(this); Promise.resolve().then(() => this.onopen?.()); }
      send(data) { socketSends.push(JSON.parse(data)); }
      close() { this.readyState = 3; }
    },
    jsnes: { Browser: class {}, Controller: { BUTTON_A: 0, BUTTON_B: 1, BUTTON_SELECT: 2, BUTTON_START: 3, BUTTON_UP: 4, BUTTON_DOWN: 5, BUTTON_LEFT: 6, BUTTON_RIGHT: 7 } },
    EJS_emulator: { gameManager: { simulateInput: () => {} } },
    __GC_INPUT_LOG__: [],
  };
  const canvas = elements.get('screen');
  canvas.getContext = () => ({
    createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }),
    putImageData: () => {},
  });
  const sandbox = Object.assign(window, {
    window, document, navigator: window.navigator, location: window.location,
    WebSocket: window.WebSocket, AudioContext: window.AudioContext, jsnes: window.jsnes,
    requestAnimationFrame: window.requestAnimationFrame, setTimeout: window.setTimeout,
    clearTimeout: window.clearTimeout, console,
  });
  return {
    window, document, elements, listeners, frames, timers, socketSends, sockets, sandbox,
    fire(type, event = {}) { (listeners[type] || []).forEach((fn) => fn({ code: '', repeat: false, ctrlKey: false, metaKey: false, altKey: false, preventDefault() {}, ...event })); },
    tick() { const pending = frames.splice(0); pending.forEach((fn) => fn()); },
  };
}

function inlineScripts(html) {
  return [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]);
}

function mount(html, options = {}) {
  const h = harness(options);
  const scripts = inlineScripts(html);
  const shellScript = scripts.find((script) => script.includes('window.__GC_PLAYER_CONFIG__'));
  if (!shellScript) throw new Error('No shared shell script found');
  vm.runInNewContext(shellScript, h.sandbox);
  // The engine glue is mounted by the page; exercise it directly in tests that
  // need a specific adapter without going through a real emulator.
  return h;
}

module.exports = { harness, inlineScripts, mount, element };
