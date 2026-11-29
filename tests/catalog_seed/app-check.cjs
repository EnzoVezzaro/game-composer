// Real Electron evidence for the seeded local catalog.
//
// Launches the actual desktop shell against the seeded SQLite catalog, walks
// the Library consoles / games / controllers routes and screenshots each view.
// Also checks that the item-187 phone (QR) controller bridge is still exposed
// and listed as a sandbox row action.  Nothing is pushed, deployed or started
// in Kiri by this script.
//
// Run:  GAMECOMPOSER_PYTHON=<venv python> node tests/catalog_seed/app-check.cjs
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { chromium, _electron: electron } = require('/Users/mac/.local/lib/node_modules/playwright');

const REPO = path.resolve(__dirname, '..', '..');
const DATA = process.env.GC_SEED_DATA_DIR || path.join(__dirname, '.data');
const PY = process.env.GAMECOMPOSER_PYTHON || path.join(REPO, '.venv', 'bin', 'python');
const ART = path.join(__dirname, 'evidence', 'app');
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function electronPath() {
  const candidates = [
    path.join(REPO, 'desktop', 'node_modules', 'electron'),
    '/Users/mac/orca/workspaces/game-composer/gc-library-add/desktop/node_modules/electron',
    '/Users/mac/orca/workspaces/game-composer/gc-n64-url/desktop/node_modules/electron',
  ];
  for (const candidate of candidates) if (fs.existsSync(candidate)) return require(candidate);
  throw new Error('no Electron installation available');
}

async function main() {
  fs.mkdirSync(ART, { recursive: true });
  const report = { startedAt: new Date().toISOString(), dataDir: DATA, checks: {}, screenshots: [], errors: [] };
  let app;
  try {
    app = await electron.launch({
      executablePath: electronPath(),
      args: [path.join(REPO, 'desktop', 'src', 'app.cjs')],
      env: { ...process.env, GAMECOMPOSER_PYTHON: PY, GAMECOMPOSER_DATA_DIR: DATA,
             GAMECOMPOSER_CACHE_DIR: path.join(process.env.HOME, 'Library/Caches/Game Composer') },
      timeout: 60000,
    });
    const page = await app.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    await page.locator('#rail-nav').waitFor({ timeout: 30000 });
    report.checks.appLaunched = true;

    const results = {};
    for (const route of ['consoles', 'games', 'controllers']) {
      await page.locator(`[data-route="${route}"]`).first().click();
      await page.locator('.library-tabs button[data-route="' + route + '"]').waitFor({ timeout: 30000 });
      await page.locator('.library-grid article[data-id]').first().waitFor({ timeout: 30000 });
      await sleep(400);
      const cards = await page.locator('.library-grid article[data-id]').evaluateAll(
        (nodes) => nodes.map((n) => ({ id: n.dataset.id, source: n.dataset.source, title: n.querySelector('h2')?.textContent })));
      results[route] = cards;
      const file = path.join(ART, `library-${route}.png`);
      await page.screenshot({ path: file, fullPage: true });
      report.screenshots.push({ path: path.relative(REPO, file), bytes: fs.statSync(file).size, sha256: sha256(file) });
    }
    report.checks.libraryCards = Object.fromEntries(Object.entries(results).map(([k, v]) => [k, v.length]));
    report.checks.libraryRoutes = Object.fromEntries(Object.entries(results).map(([k, v]) => [k, {
      ids: v.map((x) => x.id), titles: v.map((x) => x.title) }]));

    // The item-187 QR phone controller is wired through the preload bridge and
    // is offered as a sandbox row action; check the live contract, not a mock.
    report.checks.phoneBridge = await page.evaluate(() => ({
      startPhoneController: typeof window.gameComposerDesktop?.startPhoneController,
      shareableUrlGuard: typeof window.gameComposerDesktop?.checkRuntime === 'function',
    }));
    // The row action comes from the real UMD module the app loads (item 187).
    const actions = require(path.join(REPO, 'desktop', 'src', 'worlds-actions.js'));
    const rowActions = actions.serviceActions({ status: 'running', url: 'http://127.0.0.1:1/', container: 'seed' });
    report.checks.phoneRowAction = JSON.stringify(rowActions);
    report.checks.phoneBridgePresent =
      report.checks.phoneBridge.startPhoneController === 'function'
      && report.checks.phoneRowAction.includes('phone');
  } catch (error) {
    report.errors.push(String(error && error.stack || error));
  } finally {
    if (app) await app.close();
  }
  report.outcome =
    Object.values(report.checks.libraryCards || {}).every((n) => n >= 10)
    && report.checks.phoneBridgePresent ? 'passed' : 'failed';
  fs.writeFileSync(path.join(ART, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ outcome: report.outcome, counts: report.checks.libraryCards,
                               phone: report.checks.phoneBridge, screenshots: report.screenshots.length,
                               errors: report.errors }, null, 2));
  process.exitCode = report.outcome === 'passed' ? 0 : 1;
}

main();
