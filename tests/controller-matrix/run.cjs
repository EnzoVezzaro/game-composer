// Runs drive.cjs against every target in targets.json in one browser.
//   node tests/controller-matrix/run.cjs --targets DIR/targets.json --browser chrome|firefox|webkit|electron --out DIR
// electron: launches the real Kitty desktop app (isolated user-data dir) and
// opens each player through the app's own "Open player" IPC, i.e. the native
// Kitty player window, then drives that window over CDP.
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { drive, INIT_SCRIPT, sleep } = require('./drive.cjs');

const PLAYWRIGHT = process.env.PLAYWRIGHT_MODULE || '/Users/mac/.local/lib/node_modules/playwright';
const { chromium, firefox, webkit } = require(PLAYWRIGHT);
const REPO = path.resolve(__dirname, '..', '..');

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
}

async function launchElectron(log) {
  const port = 9300 + Math.floor(Math.random() * 400);
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'gc-ctlmx-ud-'));
  const electronPath = require(path.join(REPO, 'desktop', 'node_modules', 'electron'));
  // app.cjs boots unless NO_BOOT is *unset*; setting it to '1' leaves no window
  // at all, so remove any inherited value rather than overriding it.
  const env = { ...process.env };
  delete env.GAMECOMPOSER_DESKTOP_NO_BOOT;
  const child = spawn(electronPath, ['.', `--remote-debugging-port=${port}`, `--user-data-dir=${userData}`], {
    cwd: path.join(REPO, 'desktop'), env, stdio: 'ignore',
  });
  for (let i = 0; i < 200; i++) {
    try { if ((await fetch(`http://127.0.0.1:${port}/json/version`)).ok) break; } catch { /* not yet */ }
    await sleep(150);
  }
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const context = browser.contexts()[0];
  let main = null;
  for (let i = 0; i < 100 && !main; i++) {
    main = context.pages().find((p) => p.url().includes('index.html'));
    if (!main) await sleep(150);
  }
  if (!main) throw new Error('Kitty main window did not appear');
  log(`Kitty app pid ${child.pid} on CDP ${port}, user data ${userData}`);
  return {
    async open(url, platform) {
      await context.addInitScript(INIT_SCRIPT);
      const before = new Set(context.pages());
      const opened = await main.evaluate(([u, p]) => window.gameComposerDesktop?.openSandboxUrl?.(u, { platform: p })
        ?? window.desktop?.openSandboxUrl?.(u, { platform: p }), [url, platform]);
      let page = null;
      for (let i = 0; i < 100 && !page; i++) {
        page = context.pages().find((p) => !before.has(p) && p.url().startsWith(url.replace(/\/$/, '')));
        if (!page) await sleep(150);
      }
      if (!page) throw new Error(`Kitty player window did not open (ipc returned ${opened})`);
      await page.waitForLoadState('load');
      // The init script only applies to new documents; reload so it runs first.
      await page.reload({ waitUntil: 'load' });
      return page;
    },
    async close() { try { await browser.close(); } catch { /* gone */ } child.kill('SIGTERM'); fs.rmSync(userData, { recursive: true, force: true }); },
    meta: { kind: 'electron', pid: child.pid },
  };
}

async function launchBrowser(kind) {
  const options = { headless: process.env.HEADED ? false : true };
  const engine = kind === 'firefox' ? firefox : kind === 'webkit' ? webkit : chromium;
  if (kind === 'chrome') options.channel = 'chrome';
  if (kind === 'chrome') options.args = ['--autoplay-policy=no-user-gesture-required'];
  if (kind === 'webkit' && process.env.WEBKIT_EXECUTABLE) options.executablePath = process.env.WEBKIT_EXECUTABLE;
  if (kind === 'firefox' && process.env.FIREFOX_EXECUTABLE) options.executablePath = process.env.FIREFOX_EXECUTABLE;
  const browser = await engine.launch(options);
  return {
    async open(url) {
      const context = await browser.newContext({
        viewport: { width: 1100, height: 900 },
        // Firefox uses its own CA store and rejects this host's CDN proxy cert
        // (SSL_ERROR_UNKNOWN). Opt in only for the matrix run; record it in the report.
        ignoreHTTPSErrors: process.env.IGNORE_HTTPS_ERRORS === '1',
      });
      await context.addInitScript(INIT_SCRIPT);
      const page = await context.newPage();
      await page.goto(url, { waitUntil: 'load' });
      return page;
    },
    async close() { await browser.close(); },
    meta: { kind, version: browser.version() },
  };
}

async function main() {
  const targets = JSON.parse(fs.readFileSync(arg('targets'), 'utf8')).filter((t) => t.url);
  const only = (arg('only', '') || '').split(',').filter(Boolean);
  const kind = arg('browser', 'chrome');
  const out = path.resolve(arg('out', path.join(REPO, 'desktop', 'docs', 'screenshots', 'controller-matrix')));
  fs.mkdirSync(out, { recursive: true });
  const log = (m) => process.stdout.write(`[${kind}] ${m}\n`);
  const host = kind === 'electron' ? await launchElectron(log) : await launchBrowser(kind);
  const report = { browser: host.meta, startedAt: new Date().toISOString(), targets: [] };
  try {
    for (const target of targets) {
      if (only.length && !only.includes(target.id)) continue;
      const prefix = `${kind}-${target.id}`;
      log(`${target.id} ${target.url}`);
      let page = null;
      try {
        page = await host.open(target.url, target.platform);
        const result = await drive(page, target, { evidenceDir: out, prefix, log: (m) => log(`  ${target.id} ${m}`) });
        report.targets.push({ id: target.id, engine: target.engine, platform: target.platform, url: target.url, ...result });
      } catch (error) {
        report.targets.push({ id: target.id, engine: target.engine, error: String(error && error.stack || error) });
        log(`  ${target.id} ERROR ${error.message}`);
      } finally {
        if (page) await page.close().catch(() => {});
      }
    }
  } finally {
    await host.close();
  }
  report.finishedAt = new Date().toISOString();
  const file = path.join(out, `${arg('label', kind)}-report.json`);
  fs.writeFileSync(file, JSON.stringify(report, null, 2) + '\n');
  for (const t of report.targets) {
    log(`${t.id}: ${(t.results || []).map((r) => `${r.path}=${r.status}${r.missing?.length ? ` missing[${r.missing}]` : ''}${r.conflicts?.length ? ` conflicts${JSON.stringify(r.conflicts)}` : ''} d=${r.idleDiff?.toFixed?.(3)}/${r.inputDiff?.toFixed?.(3)}`).join(' ') || t.error}`);
  }
  log(`report ${file}`);
}

main().catch((error) => { console.error(error); process.exit(1); });
