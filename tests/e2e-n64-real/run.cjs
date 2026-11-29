// Real end-to-end evidence for the owner's N64 URL case.
//
// 1. Drives the actual Electron shell: URL source -> N64 preset -> Create.
// 2. Starts the created sandbox in Kiri (the wizard's start=true does it).
// 3. Opens the published player URL in Chromium and captures real frames.
// 4. Sends a real input through the player's X11 bridge and captures again.
//
// Run (from this worktree):
//   GAMECOMPOSER_PYTHON=/path/to/python \
//     node tests/e2e-n64-real/run.cjs
//
// Env overrides: GC_N64_DATA_DIR, GC_N64_NAME. Nothing is pushed or deployed.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const http = require('node:http');
const { spawnSync } = require('node:child_process');
const { chromium, _electron: electron } = require('/Users/mac/.local/lib/node_modules/playwright');

const REPO = path.resolve(__dirname, '..', '..');
const ART = path.join(__dirname, 'artifacts');
const DATA = process.env.GC_N64_DATA_DIR || path.join(__dirname, '.data');
const PY = process.env.GAMECOMPOSER_PYTHON || path.join(REPO, '.venv', 'bin', 'python');
const NAME = process.env.GC_N64_NAME || 'sm64-wizard-e2e';
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(ART, { recursive: true });
fs.mkdirSync(DATA, { recursive: true });

function get(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks) }));
    }).on('error', reject);
  });
}

function pythonStatus(manifest) {
  const code = "import sys; from gamecomposer.api import execute; print(execute(sys.argv[1], 'status'))";
  const result = spawnSync(PY, ['-c', code, manifest], {
    encoding: 'utf8', env: { ...process.env, PYTHONPATH: REPO, GAMECOMPOSER_DATA_DIR: DATA }, timeout: 60000,
  });
  return { stdout: result.stdout || '', stderr: result.stderr || '', code: result.status };
}

(async () => {
  const report = {
    startedAt: new Date().toISOString(),
    environment: { repo: REPO, dataDir: DATA, python: PY, name: NAME },
    steps: [], errors: [],
  };
  const step = (name, detail) => { report.steps.push({ at: new Date().toISOString(), name, detail }); console.log(`[step] ${name}: ${detail}`); };
  let app, browser;
  try {
    const electronPath = require(path.join(REPO, 'desktop', 'node_modules', 'electron'));
    app = await electron.launch({
      executablePath: electronPath,
      args: [path.join(REPO, 'desktop', 'src', 'app.cjs')],
      env: { ...process.env, GAMECOMPOSER_PYTHON: PY, GAMECOMPOSER_DATA_DIR: DATA,
             GAMECOMPOSER_CACHE_DIR: path.join(DATA, 'cache') },
      timeout: 60000,
    });
    const page = await app.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    step('electron', 'window opened');

    await page.click('#quick-create');
    await page.locator('.source-option').filter({ hasText: 'URL sources' }).click();
    await page.locator('button').filter({ hasText: 'Fill N64 / gopher64 example' }).click();
    report.wizardFields = await page.evaluate(() => Array.from(document.querySelectorAll('input')).map((i) => ({ label: i.getAttribute('aria-label'), value: i.value })));
    step('wizard', 'URL source selected and N64 preset filled');

    await page.getByLabel('Sandbox name').fill(NAME);
    await page.locator('.create-actions button.primary').click();
    await page.locator('.schema-fields').waitFor({ timeout: 180000 });
    step('wizard', 'stage 1 reached with composed manifest');

    await page.locator('.create-actions button.primary').click();
    await page.locator('.review-list').waitFor({ timeout: 60000 });
    await page.locator('.create-actions button.primary').click();
    step('wizard', 'Create pressed; waiting for project and Kiri start');

    const project = path.join(DATA, 'sandboxes', NAME, 'project.json');
    for (let i = 0; i < 180 && !fs.existsSync(project); i++) await sleep(1000);
    if (!fs.existsSync(project)) throw new Error(`project was not created: ${project}`);
    const meta = JSON.parse(fs.readFileSync(project, 'utf8'));
    report.project = meta;
    step('create', `${meta.id} written, source=${JSON.stringify(meta.source)}`);
    await page.screenshot({ path: path.join(ART, 'electron-after-create.png') });

    const manifest = path.join(DATA, 'sandboxes', NAME, 'gamecomposer.yml');
    report.manifestSha256 = sha(fs.readFileSync(manifest));
    let status = pythonStatus(manifest);
    for (let i = 0; i < 60 && !/http:\/\/127\.0\.0\.1:\d+\//.test(status.stdout); i++) {
      await sleep(1000); status = pythonStatus(manifest);
    }
    report.status = status;
    const match = status.stdout.match(/http:\/\/127\.0\.0\.1:\d+\//);
    if (!match) throw new Error(`no published player URL; status=${JSON.stringify(status)}`);
    const url = match[0];
    report.playerUrl = url;
    step('kiri', `published player URL ${url}`);

    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 900, height: 700 } });
    const playerPage = await context.newPage();
    let opened = false;
    for (let i = 0; i < 60 && !opened; i++) {
      try {
        await playerPage.goto(url, { waitUntil: 'domcontentloaded', timeout: 5000 });
        opened = true;
      } catch { await sleep(1000); }  // port is published before the server binds
    }
    if (!opened) throw new Error(`player never answered at ${url}`);
    await playerPage.waitForFunction(() => {
      const img = document.querySelector('#frame');
      return img && img.complete && img.naturalWidth > 0;
    }, { timeout: 90000 });
    // gopher64 compiles shaders on first boot (several seconds). Wait for a
    // real rendered frame instead of the initial empty Xvfb frame.
    let beforeFrame;
    for (let i = 0; i < 120; i++) {
      beforeFrame = await get(url + 'frame.jpg');
      if (beforeFrame.body.length > 10000) break;
      await sleep(1000);
    }
    if (beforeFrame.body.length <= 10000) throw new Error('no rendered game frame appeared');
    const playerImage = await playerPage.evaluate(() => {
      const img = document.querySelector('#frame');
      return { complete: img.complete, naturalWidth: img.naturalWidth, src: img.currentSrc };
    });
    report.playerImage = playerImage;
    if (!playerImage.naturalWidth) throw new Error('player page did not render the frame');
    step('video', `rendered frame: ${beforeFrame.body.length} bytes, player <img> width=${playerImage.naturalWidth}`);
    const beforeStatus = await get(url + 'status');
    fs.writeFileSync(path.join(ART, 'frame-before.jpg'), beforeFrame.body);
    await playerPage.screenshot({ path: path.join(ART, 'player-before.png'), fullPage: true });
    report.before = { status: beforeStatus.status, frameStatus: beforeFrame.status,
                      frameSha256: sha(beforeFrame.body), frameBytes: beforeFrame.body.length,
                      player: JSON.parse(beforeStatus.body.toString()) };

    await playerPage.locator('button').filter({ hasText: /^A$/ }).click();
    const inputResponse = await playerPage.evaluate(async () => {
      const responses = [];
      for (let i = 0; i < 3; i++) {
        responses.push(await fetch('/input', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: 'start' }),
        }).then((r) => r.json()));
        await new Promise((r) => setTimeout(r, 700));
      }
      return responses;
    });
    await sleep(1500);
    const afterFrame = await get(url + 'frame.jpg');
    const afterStatus = await get(url + 'status');
    fs.writeFileSync(path.join(ART, 'frame-after.jpg'), afterFrame.body);
    await playerPage.screenshot({ path: path.join(ART, 'player-after.png'), fullPage: true });
    report.after = { status: afterStatus.status, frameStatus: afterFrame.status,
                     frameSha256: sha(afterFrame.body), frameBytes: afterFrame.body.length,
                     player: JSON.parse(afterStatus.body.toString()) };
    report.input = { buttonA: true, startResponses: inputResponse,
                     framesChanged: report.before.frameSha256 !== report.after.frameSha256 };
    step('input', `input acknowledged=${inputResponse.every((r) => r.ok)}, frame changed=${report.input.framesChanged}`);
    if (!report.input.framesChanged || !inputResponse.every((r) => r.ok)) {
      throw new Error('input was not acknowledged or the frame did not change');
    }

    const db = spawnSync(PY, ['-c', [
      'import json,sys',
      'from gamecomposer.catalog_db import CatalogDB',
      'items = CatalogDB(sys.argv[1]).snapshot()',
      'print(json.dumps({k: [i for i in v if i.get("source") == "url"] for k,v in items.items() if isinstance(v, list)}))',
    ].join(';'), DATA], { encoding: 'utf8', env: { ...process.env, PYTHONPATH: REPO }, timeout: 60000 });
    report.catalog = db.stdout.trim() ? JSON.parse(db.stdout.trim()) : null;
    step('catalog', 'URL entries read back from SQLite');
    report.outcome = 'PASS';
  } catch (error) {
    report.outcome = 'FAIL';
    report.errors.push(String(error && error.stack || error));
    console.error(error);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (app) await app.close().catch(() => {});
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(ART, 'n64-e2e-report.json'), JSON.stringify(report, null, 2) + '\n');
    console.log(`report: ${path.join(ART, 'n64-e2e-report.json')} outcome=${report.outcome}`);
    process.exitCode = report.outcome === 'PASS' ? 0 : 1;
  }
})();
