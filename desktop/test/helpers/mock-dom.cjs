// Minimal DOM for running the renderer in Node: enough of Element for
// textContent, attributes, dataset, events, focus and a few selectors.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = path.join(__dirname, '..', '..', 'src');

class MockElement {
  constructor(tag, doc, id = null) {
    this.tagName = String(tag).toUpperCase();
    this.ownerDocument = doc;
    this.id = id;
    this.children = [];
    this.parentNode = null;
    this.attributes = {};
    this.dataset = {};
    this.listeners = {};
    this.hidden = false;
    this.disabled = false;
    this.className = '';
    this.scrollTop = 0;
    this.scrollHeight = 0;
    this._text = '';
  }

  get textContent() {
    return this._text + this.children.map((child) => child.textContent).join('');
  }

  set textContent(value) {
    this._text = String(value);
    this.children = [];
  }

  get classList() {
    return { contains: (name) => this.className.split(/\s+/).includes(name) };
  }

  setAttribute(name, value) {
    this.attributes[name] = String(value);
    if (name === 'disabled') this.disabled = true; // reflected, as in a real DOM
  }
  getAttribute(name) { return name in this.attributes ? this.attributes[name] : null; }
  removeAttribute(name) { delete this.attributes[name]; }
  addEventListener(type, handler) { (this.listeners[type] ||= []).push(handler); }

  dispatch(type, event = {}) {
    const results = (this.listeners[type] || []).map((handler) => handler({ preventDefault() {}, target: this, ...event }));
    return Promise.all(results);
  }

  click() { return this.disabled ? Promise.resolve() : this.dispatch('click'); }
  focus() { this.ownerDocument.activeElement = this; }

  append(...nodes) {
    for (const node of nodes) { node.parentNode = this; this.children.push(node); }
  }

  replaceChildren(...nodes) {
    this.children = [];
    this._text = '';
    this.append(...nodes);
  }

  contains(node) {
    for (let current = node; current; current = current.parentNode) if (current === this) return true;
    return false;
  }

  closest(tag) {
    for (let current = this; current; current = current.parentNode) if (current.tagName === tag.toUpperCase()) return current;
    return null;
  }

  descendants() {
    return this.children.flatMap((child) => [child, ...child.descendants()]);
  }

  // Supports: ".class", "tag", "[data-x]", '[data-x="v"]', "button:not([disabled])".
  querySelectorAll(selector) {
    return this.descendants().filter((node) => matches(node, selector));
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
}

function camel(name) {
  return name.replace(/^data-/, '').replace(/-([a-z])/g, (_m, letter) => letter.toUpperCase());
}

function matches(node, selector) {
  if (selector === 'button:not([disabled])') return node.tagName === 'BUTTON' && !node.disabled;
  if (selector.startsWith('.')) return node.classList.contains(selector.slice(1));
  const attr = /^\[([a-z-]+)(?:="([^"]*)")?\]$/.exec(selector);
  if (attr) {
    const key = camel(attr[1]);
    const value = attr[1].startsWith('data-') ? node.dataset[key] : node.attributes[attr[1]];
    return attr[2] === undefined ? value !== undefined : value === attr[2];
  }
  return node.tagName === selector.toUpperCase();
}

function loadRenderer(desktop) {
  const html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
  const elements = new Map();
  const document = {
    activeElement: null,
    getElementById(id) {
      if (!html.includes(`id="${id}"`)) return null;
      if (!elements.has(id)) elements.set(id, new MockElement('div', document, id));
      return elements.get(id);
    },
    createElement(tag) { return new MockElement(tag, document); },
    createRange() { return { selectNodeContents() {} }; },
  };
  const window = {
    document,
    gameComposerDesktop: desktop,
    navigator: { clipboard: { writeText: async () => {} } },
    getSelection: () => ({ removeAllRanges() {}, addRange() {} }),
    setTimeout: () => 0,
    setInterval: () => 1,
    clearInterval: () => {},
  };
  const context = vm.createContext({ window, Date, Object, String, Number, Math, Boolean, Error, Array, JSON, Promise, URL, RegExp });
  for (const file of ['pixel-art.js', 'studio-status.js', 'ui-core.js', 'sandbox-model.js', 'worlds-actions.js', 'worlds-view.js', 'renderer.js']) {
    vm.runInContext(fs.readFileSync(path.join(SRC, file), 'utf8'), context, { filename: file });
  }
  return { el: (id) => document.getElementById(id), document, window };
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

module.exports = { loadRenderer, MockElement, flush };
