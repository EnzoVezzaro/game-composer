// Diagnostic (not acceptance evidence): run against a player URL, optionally
// injecting EmulatorJS options, e.g. INJECT="EJS_defaultOptions = { webgl2Enabled: 'enabled' };"
//   URL=http://127.0.0.1:<port>/ TAG=webgl2 OUT=<dir> node tests/e2e-desktop/diagnostics/snes-core-variant.cjs
// Diagnostic only: serve a modified player.html via route to test core choices.
const fs = require('fs');
const { _electron } = require(process.env.PLAYWRIGHT_CORE || '/private/tmp/gc2-e2e-playwright/node_modules/playwright-core');
const { frameStats } = require('../png.cjs');
const inject = process.env.INJECT || '';
(async () => {
  const app = await _electron.launch({ executablePath: require('../../../desktop/node_modules/electron'), args: [__dirname + '/open-url-window.cjs'], env: { ...process.env } });
  const page = await app.firstWindow();
  await page.route(process.env.URL, async (route) => {
    const res = await route.fetch(); let body = await res.text();
    body = body.replace("EJS_startOnLoaded = false;", "EJS_startOnLoaded = false;\n" + inject);
    route.fulfill({ response: res, body });
  });
  page.on('request', r => { if (/cores\//.test(r.url())) console.log('CORE', r.url()); });
  await page.reload(); await page.waitForLoadState('load');
  const s = page.locator('.ejs_start_button');
  await s.waitFor({ state: 'visible', timeout: 60000 });
  for (let i = 0; i < 3 && await s.isVisible().catch(() => false); i++) { await s.click(); await page.waitForTimeout(3000); }
  await page.waitForFunction(() => EJS_emulator.started, null, { timeout: 60000 });
  await page.waitForTimeout(5000);
  const shot = async (n) => { const f = `${process.env.OUT || __dirname}/${process.env.TAG}-${n}.png`; await page.locator('#game canvas').last().screenshot({ path: f }); const st = frameStats(fs.readFileSync(f)); console.log(n, st.distinctColours, st.significantColours, st.dominantColourShare); };
  await shot('0-before');
  await page.keyboard.down('Enter'); await page.waitForTimeout(150); await page.keyboard.up('Enter');
  await page.waitForTimeout(3000); await shot('1-after-start');
  await page.keyboard.down('z'); await page.waitForTimeout(150); await page.keyboard.up('z');
  await page.waitForTimeout(3000); await shot('2-after-a');
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(1500); await page.keyboard.up('ArrowUp');
  await page.waitForTimeout(1500); await shot('3-after-up');
  await app.close();
})().catch(e => { console.error(e); process.exit(1); });
