// Diagnostic sweep: which input sequence, if any, leaves a recognisable frame.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const OUT = path.join(__dirname, 'artifacts', 'diagnostic-variants');
fs.mkdirSync(OUT, { recursive: true });
const URL = process.env.PLAYER_URL || 'http://127.0.0.1:5601/';
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

const variants = [
  { name: 'button-x-B', steps: [['x', 300]] },
  { name: 'button-s-Y', steps: [['s', 300]] },
  { name: 'button-v-SELECT', steps: [['v', 300]] },
  { name: 'button-a-X', steps: [['a', 300]] },
  { name: 'button-q-L', steps: [['q', 300]] },
  { name: 'button-e-R', steps: [['e', 300]] },
  { name: 'button-down', steps: [['ArrowDown', 300]] },
  { name: 'button-left', steps: [['ArrowLeft', 300]] },
];

async function cap(page, name, tag, log) {
  const p = path.join(OUT, `${name}-${tag}.png`);
  await page.locator('#game canvas').last().screenshot({ path: p });
  const b = fs.readFileSync(p);
  log.push({ tag, file: path.basename(p), bytes: b.length, sha256: sha(b), iso: new Date().toISOString() });
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: false });
  for (const v of variants) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    const errs = [];
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    page.on('pageerror', e => errs.push('PAGEERROR: ' + e.message));
    await page.goto(URL, { waitUntil: 'load' });
    await page.locator('.ejs_start_button').waitFor({ state: 'visible', timeout: 30000 });
    await page.locator('.ejs_start_button').click();
    await page.waitForFunction(() => window.EJS_emulator && window.EJS_emulator.started && !window.EJS_emulator.paused, { timeout: 30000 });
    await page.waitForTimeout(4000);
    const log = [];
    await cap(page, v.name, 'before', log);
    for (const [key, ms] of v.steps) {
      if (key === 'wait') { await page.waitForTimeout(ms); continue; }
      await page.keyboard.down(key);
      // sample mid-hold to catch transient frames
      await page.waitForTimeout(Math.min(400, ms));
      await cap(page, v.name, `mid-${key}`, log);
      await page.waitForTimeout(Math.max(0, ms - Math.min(400, ms)));
      await page.keyboard.up(key);
      await page.waitForTimeout(600);
      await cap(page, v.name, `after-${key}`, log);
    }
    await page.waitForTimeout(1500);
    await cap(page, v.name, 'final', log);
    console.log(JSON.stringify({ variant: v.name, log, errs }));
    fs.writeFileSync(path.join(OUT, `${v.name}.json`), JSON.stringify({ variant: v.name, log, errs }, null, 2));
    await ctx.close();
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
