const { chromium } = require('/Users/mac/.local/lib/node_modules/playwright');
const { INIT_SCRIPT } = require('../drive.cjs');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const context = await browser.newContext();
  await context.addInitScript(INIT_SCRIPT);
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:60827/', { waitUntil: 'load' });
  await page.click('#start');
  await page.waitForSelector('#screen canvas');
  await page.waitForTimeout(2000);
  console.log(JSON.stringify(await page.evaluate(() => {
    const proto = window.jsnes && window.jsnes.NES && window.jsnes.NES.prototype;
    const adapter = window.KittyPlayerShell && window.KittyPlayerShell.adapter;
    return {
      jsnesType: typeof window.jsnes,
      nesProto: Boolean(proto),
      wrapped: Boolean(proto && proto.__mx),
      adapterKeys: adapter ? Object.keys(adapter) : null,
      config: window.KittyPlayerShell && window.KittyPlayerShell.config,
      log: window.__MX_LOG__.slice(-5),
    };
  }), null, 2));
  await page.evaluate(() => {
    window.__DBG__ = [];
    const a = window.KittyPlayerShell.adapter;
    const orig = a.press;
    a.press = function (name, down) { window.__DBG__.push([name, down]); return orig.call(this, name, down); };
  });
  await page.keyboard.down('x'); await page.waitForTimeout(200); await page.keyboard.up('x');
  console.log('after key X', JSON.stringify(await page.evaluate(() => ({ dbg: window.__DBG__, log: window.__MX_LOG__.slice(-5) }))));
  await browser.close();
})();
