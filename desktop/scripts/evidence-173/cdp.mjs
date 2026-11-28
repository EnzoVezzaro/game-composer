// node cdp.mjs eval "<js>"  |  node cdp.mjs shot <out.png>   (reads the app page over the local DevTools port)
const [mode, arg] = process.argv.slice(2);
const targets = await (await fetch('http://127.0.0.1:9333/json')).json();
const page = targets.find((t) => t.type === 'page' && t.url.endsWith('index.html'));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 0;
const call = (method, params = {}) => new Promise((resolve) => {
  const my = ++id;
  ws.addEventListener('message', function on(ev) {
    const msg = JSON.parse(ev.data);
    if (msg.id === my) { ws.removeEventListener('message', on); resolve(msg.result); }
  });
  ws.send(JSON.stringify({ id: my, method, params }));
});
if (mode === 'eval') {
  const r = await call('Runtime.evaluate', { expression: arg, returnByValue: true, awaitPromise: true });
  console.log(typeof r.result.value === 'string' ? r.result.value : JSON.stringify(r.result.value ?? r, null, 1));
} else if (mode === 'shot') {
  const fs = await import('node:fs');
  const r = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  fs.writeFileSync(arg, Buffer.from(r.data, 'base64'));
  console.log('shot', arg);
}
if (mode === 'click') {
  // arg: a CSS selector or "label:<aria-label or text>"; sends real mouse events at the element centre.
  const r = await call('Runtime.evaluate', { returnByValue: true, expression: `(() => {
    const a = ${JSON.stringify(arg)};
    const all = [...document.querySelectorAll('button, a')];
    const el = a.startsWith('label:') ? all.find((b) => b.offsetParent && ((b.getAttribute('aria-label') || '') === a.slice(6) || b.innerText.trim() === a.slice(6))) : document.querySelector(a);
    if (!el) return null; el.scrollIntoView({ block: 'center' }); const b = el.getBoundingClientRect();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2, disabled: Boolean(el.disabled) };
  })()` });
  const at = r.result.value;
  if (!at) { console.log('NOT FOUND', arg); process.exit(1); }
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
    await call('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: 'left', clickCount: 1 });
  }
  console.log('clicked', arg, at.disabled ? '(disabled)' : '');
}
if (mode === 'key') {
  const [key, code, keyCode] = arg.split(',');
  for (const type of ['keyDown', 'keyUp']) await call('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: Number(keyCode) });
  console.log('key', key);
}
ws.close();
