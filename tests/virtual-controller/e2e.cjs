// Item 187 — decisive end-to-end evidence for the phone virtual controller.
//
// Real flow: Kiri sandbox (true emulator-host in the container) -> real Kitty
// desktop app button -> LAN bridge -> simulated phone on the LAN URL -> button
// press -> authoritative emulator input -> real game frame changes.
//
// Run from the repository root: node tests/virtual-controller/e2e.cjs
'use strict';

const assert = require('node:assert/strict');
const { execFileSync, spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('/Users/mac/.local/lib/node_modules/playwright');

const REPO = path.resolve(__dirname, '..', '..');
const DESKTOP = path.join(REPO, 'desktop');
const MANIFEST = path.join(REPO, 'templates', '02-nes-local-homebrew', 'gamecomposer.yml');
const PYTHON = path.join(REPO, '.venv', 'bin', 'python');
const EVIDENCE = path.join(__dirname, 'evidence');
const CDP_PORT = 9237;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const now = () => new Date().toISOString();
const sha256 = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');
const cli = (args, options = {}) => execFileSync(PYTHON, ['-m', 'gamecomposer.cli', ...args], {
  cwd: REPO, encoding: 'utf8', timeout: 120_000, ...options,
});

fs.mkdirSync(EVIDENCE, { recursive: true });
const artifacts = [];
function save(name, buffer) {
  const target = path.join(EVIDENCE, name);
  fs.writeFileSync(target, buffer);
  artifacts.push({ path: path.relative(REPO, target), bytes: buffer.length, sha256: sha256(buffer) });
  return target;
}

function findSessionFile() {
  const roots = [
    path.join(os.homedir(), 'Library', 'Application Support'),
    os.tmpdir(),
  ];
  for (const root of roots) {
    let entries = [];
    try { entries = fs.readdirSync(root, { withFileTypes: true }); } catch { continue; }
    if (root === os.tmpdir()) {
      const direct = path.join(root, 'gc-virtual-controller-session.json');
      if (fs.existsSync(direct)) return direct;
      for (const entry of entries) {
        if (!entry.isDirectory() || !entry.name.startsWith('gc-controller-test-')) continue;
        const candidate = path.join(root, entry.name, 'gc-virtual-controller-session.json');
        if (fs.existsSync(candidate)) return candidate;
      }
      continue;
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const candidate = path.join(root, entry.name, 'gc-virtual-controller-session.json');
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return null;
}

async function waitFor(predicate, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = await predicate();
    if (value) return value;
    await sleep(150);
  }
  throw new Error(`timed out waiting for ${label}`);
}

async function main() {
  const report = { startedAt: now(), outcome: 'running', steps: [] };
  let instance = null;
  let playerUrl = null;
  let appProcess = null;
  let viewer = null;
  let servicePid = null;
  const log = (message) => { report.steps.push({ at: now(), message }); process.stdout.write(`e2e: ${message}\n`); };

  try {
    // 1. Throwaway sandbox in this worktree only.
    const up = cli(['-f', MANIFEST, '--no-open', '--new', 'up', 'nes']);
    instance = /^instance:\s*(\S+)/m.exec(up)?.[1] ?? null;
    playerUrl = /nes:\s+started\s+(http:\/\/\S+)/.exec(up)?.[1] ?? null;
    assert.ok(instance && playerUrl, `unexpected up output: ${up}`);
    log(`throwaway Kiri sandbox instance ${instance} at ${playerUrl}`);
    report.sandbox = { manifest: path.relative(REPO, MANIFEST), instance, playerUrl };

    // 2. Real Kitty desktop app, driven over Chrome DevTools Protocol.
    const electronPath = require(path.join(DESKTOP, 'node_modules', 'electron'));
    appProcess = spawn(electronPath, ['.', `--remote-debugging-port=${CDP_PORT}`], {
      cwd: DESKTOP, env: { ...process.env, GAMECOMPOSER_DESKTOP_NO_BOOT: '' },
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    let appStderr = '';
    let appExit = null;
    appProcess.stderr.on('data', (chunk) => { appStderr += chunk.toString(); });
    appProcess.on('exit', (code, signal) => { appExit = { code, signal, at: now() }; });
    await waitFor(async () => {
      try { return (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).ok; } catch { return false; }
    }, 30_000, 'Electron remote debugging');
    const appBrowser = await chromium.connectOverCDP(`http://127.0.0.1:${CDP_PORT}`);
    const appContext = appBrowser.contexts()[0];
    const appPage = await waitFor(async () => appContext.pages().find((page) => page.url().includes('index.html')), 15_000, 'Kitty window');
    log('Kitty window attached over CDP');
    await appPage.click('#template-list [data-id="02-nes-local-homebrew"]');
    log('opened the local-homebrew template in the real app');
    await appPage.click('#nav-sandboxes');
    const rowKey = `${MANIFEST}#${instance}#nes`;
    const phoneAction = `[data-focus-key="${rowKey}|phone"]`;
    try {
      await appPage.waitForSelector(phoneAction, { state: 'attached', timeout: 90_000 });
    } catch (error) {
      save('app-diagnostic.png', await appPage.screenshot());
      const diagnostic = {
        url: appPage.url(),
        projectError: await appPage.textContent('#project-error-detail').catch(() => null),
        sandboxError: await appPage.textContent('#sandbox-error').catch(() => null),
        rows: await appPage.textContent('#sandbox-rows').catch(() => null),
        focusKeys: await appPage.locator('[data-focus-key]').evaluateAll((nodes) => nodes.map((node) => node.dataset.focusKey)).catch(() => []),
        phoneCount: await appPage.locator(phoneAction).count().catch(() => -1),
        projectName: await appPage.textContent('#project-name').catch(() => null),
        stderr: appStderr.slice(-4000),
      };
      save('app-diagnostic.json', JSON.stringify(diagnostic, null, 2));
      throw error;
    }
    await appPage.locator(`[data-focus-key="row:${rowKey}|menu"]`).click();
    await appPage.locator(phoneAction).click();
    await sleep(600);
    save('app-phone-action.png', await appPage.screenshot());
    log('clicked the real app Phone controller action');
    report.app = { electron: electronPath, pid: appProcess.pid, cdpPort: CDP_PORT, phoneActionClicked: true };

    let sessionFile = null;
    try {
      sessionFile = await waitFor(async () => {
        const found = findSessionFile();
        if (!found) return null;
        try {
          const session = JSON.parse(fs.readFileSync(found, 'utf8'));
          const same = String(session.endpoint || '').replace(/\/$/, '') === playerUrl.replace(/\/$/, '');
          return session.joinUrl && same ? { found, session } : null;
        } catch { return null; }
      }, 20_000, 'controller session file');
    } catch (error) {
      if (!appPage.isClosed()) {
        try { save('app-session-diagnostic.png', await appPage.screenshot()); } catch { /* screenshot unavailable */ }
      }
      save('app-session-diagnostic.json', JSON.stringify({
        appExit,
        notice: await appPage.textContent('#sandbox-notice').catch(() => null),
        error: await appPage.textContent('#sandbox-error').catch(() => null),
        supportDirs: (() => {
          const root = path.join(os.homedir(), 'Library', 'Application Support');
          return fs.readdirSync(root).filter((name) => fs.existsSync(path.join(root, name, 'gc-virtual-controller-session.json')) || fs.existsSync(path.join(root, name, 'gc-virtual-controller.log')));
        })(),
        logs: (() => {
          const root = path.join(os.homedir(), 'Library', 'Application Support');
          return fs.readdirSync(root).filter((name) => fs.existsSync(path.join(root, name, 'gc-virtual-controller.log')))
            .map((name) => ({ dir: name, text: fs.readFileSync(path.join(root, name, 'gc-virtual-controller.log'), 'utf8') }));
        })(),
        stderr: appStderr.slice(-4000),
      }, null, 2));
      throw error;
    }
    servicePid = sessionFile.session.pid;
    const { joinUrl, qrUrl, lanIp, port, endpoint } = sessionFile.session;
    assert.equal(endpoint.replace(/\/$/, ''), playerUrl.replace(/\/$/, ''));
    const token = joinUrl.split('#')[1];
    assert.ok(token && !qrUrl.includes('#'));
    log(`LAN bridge ${lanIp}:${port} forwarding to ${endpoint}`);
    report.controller = {
      lanIp, port, endpoint, qrUrl, sessionFile: sessionFile.found, servicePid,
      joinOrigin: joinUrl.split('#')[0], tokenLength: token.length,
    };
    report.controller.health = await (await fetch(`http://${lanIp}:${port}/health`)).json();
    assert.equal(report.controller.health.upstream, 'connected');

    // 3. Ordinary browser pages: player (loopback), QR code, simulated phone (LAN).
    viewer = await chromium.launch({ headless: true });
    const playerPage = await viewer.newPage({ viewport: { width: 900, height: 700 } });
    await playerPage.goto(playerUrl, { waitUntil: 'load' });
    await playerPage.click('#start');
    await playerPage.waitForFunction(() => document.querySelector('#status').textContent.includes('Playing'), null, { timeout: 20_000 });
    const captureFrame = async (name) => {
      const png = await playerPage.locator('#screen').screenshot();
      save(name, png);
      return sha256(png);
    };
    const before = await captureFrame('player-before.png');
    await sleep(250);
    const baseline = await captureFrame('player-baseline.png'); // static without input

    const qrPage = await viewer.newPage({ viewport: { width: 430, height: 900 } });
    await qrPage.goto(qrUrl, { waitUntil: 'load' });
    save('qr-page.png', await qrPage.screenshot());
    save('qr.svg', Buffer.from(await (await fetch(`http://${lanIp}:${port}/qr.svg`)).text()));
    await qrPage.locator('#qr svg').screenshot({ path: path.join(EVIDENCE, 'qr-module.png') });
    artifacts.push({
      path: 'tests/virtual-controller/evidence/qr-module.png',
      bytes: fs.statSync(path.join(EVIDENCE, 'qr-module.png')).size,
      sha256: sha256(fs.readFileSync(path.join(EVIDENCE, 'qr-module.png'))),
    });
    const decoded = execFileSync('swift', [path.join(__dirname, 'decode-qr.swift'), path.join(EVIDENCE, 'qr-module.png')], { encoding: 'utf8' });
    save('qr-decoded.txt', decoded);
    assert.ok(decoded.includes(joinUrl), `QR decoded to ${decoded.trim()} not ${joinUrl}`);
    log('QR code independently decoded by macOS Vision to the LAN invite URL');

    const phoneContext = await viewer.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const phonePage = await phoneContext.newPage();
    await phonePage.goto(joinUrl, { waitUntil: 'load' });
    await phonePage.waitForFunction(() => document.querySelector('#status').textContent.startsWith('Connected'), null, { timeout: 15_000 });
    save('controller-page.png', await phonePage.screenshot());
    log(`simulated phone on ${new URL(joinUrl).origin} connected: ${await phonePage.textContent('#status')}`);

    const emulatorBefore = await (await fetch(playerUrl.replace(/\/$/, '') + '/health')).json();
    const button = phonePage.locator('[data-button="START"]');
    const box = await button.boundingBox();
    assert.ok(box, 'START button is visible on the phone page');
    await phonePage.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await phonePage.mouse.down();
    await sleep(300);
    const after = await captureFrame('player-after.png');
    await phonePage.mouse.up();
    await sleep(150);
    const emulatorAfter = await (await fetch(playerUrl.replace(/\/$/, '') + '/health')).json();
    const pixels = JSON.parse(execFileSync('python3', [path.join(__dirname, 'analyze-frames.py'),
      path.join(EVIDENCE, 'player-before.png'), path.join(EVIDENCE, 'player-after.png')], { encoding: 'utf8' }));
    save('frame-analysis.json', JSON.stringify(pixels, null, 2) + '\n');

    assert.equal(before, baseline, 'title screen must be stable without input');
    assert.notEqual(after, before, 'the game frame must change after the phone button press');
    assert.ok(emulatorAfter.inputEvents > emulatorBefore.inputEvents, 'input must reach the authoritative emulator');
    assert.equal(emulatorAfter.lastInput.button, 'START');
    log(`frame changed: ${before.slice(0, 16)} -> ${after.slice(0, 16)} (${(pixels.changedRatio * 100).toFixed(1)}% pixels), emulator inputEvents ${emulatorBefore.inputEvents} -> ${emulatorAfter.inputEvents}`);

    const containerName = execFileSync('kiri', ['ps'], { encoding: 'utf8' }).split(/\r?\n/)
      .find((line) => line.includes(`127.0.0.1:${new URL(playerUrl).port}->8080/tcp`))?.trim().split(/\s+/).pop();
    if (containerName) {
      const logs = execFileSync('kiri', ['logs', containerName], { encoding: 'utf8', timeout: 30_000 });
      save('kiri-emulator-input.log', logs);
      const relevant = logs.split(/\r?\n/).filter((line) => line.includes('emulator-host: input')).slice(-8);
      assert.ok(relevant.length > 0, 'container log must show input reached jsnes');
      log(`container ${containerName} logged ${relevant.length} input edges`);
      report.container = { name: containerName, inputLines: relevant };
    }
    report.frame = { before, baseline, after, ...pixels };
    report.emulator = { before: emulatorBefore, after: emulatorAfter };
    report.qr = { decoded: decoded.trim(), verifiedBy: 'macOS Vision VNDetectBarcodesRequest' };
    report.outcome = 'passed';
  } catch (error) {
    report.outcome = 'failed';
    report.error = error.stack || String(error);
    process.stderr.write(`e2e FAILED: ${report.error}\n`);
  } finally {
    if (viewer) await viewer.close().catch(() => {});
    if (appProcess && !appProcess.killed) appProcess.kill('SIGTERM');
    if (servicePid) { try { process.kill(servicePid, 'SIGTERM'); } catch { /* already stopped */ } }
    await sleep(400);
    if (instance) {
      try {
        cli(['-f', MANIFEST, '--no-open', '--instance', instance, 'down', 'nes']);
        log(`removed throwaway sandbox instance ${instance}`);
      } catch (error) { log(`cleanup warning: ${error.message}`); }
    }
    report.finishedAt = now();
    report.artifacts = artifacts;
    save('report.json', JSON.stringify(report, null, 2) + '\n');
    const md = [
      '# Phone controller — end-to-end evidence',
      '',
      `- Result: **${report.outcome}**`,
      `- Started: ${report.startedAt} · Finished: ${report.finishedAt}`,
      `- Sandbox: ${report.sandbox ? `instance ${report.sandbox.instance} at ${report.sandbox.playerUrl}` : 'none'}`,
      `- LAN bridge: ${report.controller ? `${report.controller.lanIp}:${report.controller.port} -> ${report.controller.endpoint}` : 'none'}`,
      `- QR decode (macOS Vision): ${report.qr ? `\`${report.qr.decoded}\`` : 'not obtained'}`,
      `- Frame SHA-256 before: \`${report.frame?.before || '—'}\``,
      `- Frame SHA-256 after START: \`${report.frame?.after || '—'}\``,
      `- Changed pixels: ${report.frame ? `${(report.frame.changedRatio * 100).toFixed(1)}%` : '—'}`,
      `- Authoritative input events: ${report.emulator ? `${report.emulator.before.inputEvents} -> ${report.emulator.after.inputEvents}` : '—'}`,
      '',
      '## Steps',
      ...(report.steps || []).map((step) => `- ${step.at} — ${step.message}`),
      '',
      '## Evidence files (SHA-256)',
      '',
      '| File | Bytes | SHA-256 |',
      '| --- | ---: | --- |',
      ...artifacts.map((item) => `| \`${item.path}\` | ${item.bytes} | \`${item.sha256}\` |`),
      '',
      report.error ? `## Error\n\n\`\`\`\n${report.error}\n\`\`\`\n` : '',
    ].join('\n');
    save('report.md', md);
  }
  if (report.outcome !== 'passed') process.exitCode = 1;
}

main();
