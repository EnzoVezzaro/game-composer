const fs = require('node:fs');
const { firefox } = require('/Users/mac/.local/lib/node_modules/playwright');
(async () => {
  const browser = await firefox.launch();
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  const page = await context.newPage();
  const events = [];
  page.on('console', (m) => events.push({ kind: 'console', type: m.type(), text: m.text().slice(0, 300) }));
  page.on('pageerror', (e) => events.push({ kind: 'pageerror', text: e.message.slice(0, 300) }));
  page.on('requestfailed', (r) => events.push({ kind: 'requestfailed', url: r.url().slice(0, 160), error: r.failure()?.errorText }));
  await page.goto('http://127.0.0.1:61753/', { waitUntil: 'load' });
  await page.waitForTimeout(5000);
  const before = await page.evaluate(() => ({
    hasEjs: Boolean(window.EJS_emulator),
    started: window.EJS_emulator?.started,
    paused: window.EJS_emulator?.paused,
    failedToStart: window.EJS_emulator?.failedToStart,
    startButton: Boolean(document.querySelector('.ejs_start_button')),
    gameText: document.querySelector('#game')?.innerText?.slice(0, 300),
  }));
  const start = page.locator('.ejs_start_button');
  if (await start.count()) await start.click().catch((e) => events.push({ kind: 'clickerror', text: String(e) }));
  await page.waitForTimeout(15000);
  const after = await page.evaluate(() => ({
    hasEjs: Boolean(window.EJS_emulator),
    started: window.EJS_emulator?.started,
    paused: window.EJS_emulator?.paused,
    failedToStart: window.EJS_emulator?.failedToStart,
    gameText: document.querySelector('#game')?.innerText?.slice(0, 300),
    gameManager: Boolean(window.EJS_emulator?.gameManager),
  }));
  fs.writeFileSync('tests/controller-matrix/evidence/firefox-ejs-debug.png', await page.screenshot());
  console.log(JSON.stringify({ before, after, events: events.slice(-40) }, null, 2));
  await browser.close();
})();
