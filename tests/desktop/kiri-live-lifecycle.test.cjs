const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const path = require('node:path');
const test = require('node:test');
const { createPythonApiTransport } = require('../../desktop/src/python-api-bridge.cjs');

const execFileAsync = promisify(execFile);
const repositoryRoot = path.resolve(__dirname, '../..');
const configPath = path.join(repositoryRoot, 'gamecomposer.yml');
const shouldRun = process.env.GAME_COMPOSER_LIVE_KIRI === '1';

async function probe(url) {
  const deadline = Date.now() + 15_000;
  let lastError;
  do {
    try {
      return await execFileAsync('curl', [
        '--silent', '--show-error', '--output', '/dev/null',
        '--write-out', '%{http_code}\t%{content_type}\t%{size_download}',
        '--max-time', '4', url,
      ]);
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
  } while (Date.now() < deadline);
  throw lastError;
}

test('Electron SDK bridge drives a live Kiri browser player lifecycle', { skip: !shouldRun }, async () => {
  const { createGameComposerClient } = await import('../../sdk/dist/index.js');
  const client = createGameComposerClient(createPythonApiTransport({ repositoryRoot }));
  const options = { configPath, projectDirectory: repositoryRoot };
  let started = false;

  async function run(operation) {
    const timestamp = new Date().toISOString();
    const response = await client[operation](options);
    console.log(JSON.stringify({ timestamp, operation, response }));
    return response;
  }

  try {
    const up = await run('up');
    started = true;
    const playerUrl = up.match(/https?:\/\/\S+/)?.[0];
    assert.ok(playerUrl, `Kiri up response did not contain a player URL: ${up}`);

    const status = await run('status');
    assert.match(status, /nes: running/);
    assert.ok(status.includes(playerUrl), `status did not return the up URL: ${status}`);

    for (const resource of ['', 'jsnes.js', 'rom']) {
      const url = new URL(resource, playerUrl).href;
      const { stdout } = await probe(url);
      const [http, contentType, bytes] = stdout.split('\t');
      const evidence = {
        timestamp: new Date().toISOString(),
        http: Number(http),
        url,
        contentType,
        bytes: Number(bytes),
      };
      console.log(JSON.stringify(evidence));
      assert.equal(evidence.http, 200, `${url} returned HTTP ${evidence.http}`);
      assert.ok(evidence.bytes > 0, `${url} returned an empty body`);
    }
  } finally {
    if (started) {
      const down = await run('down');
      assert.match(down, /nes: removed/);
      const status = await run('status');
      assert.match(status, /nes: absent/);
    }
  }
});
