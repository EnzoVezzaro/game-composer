// Fake Kiri CLI answers shaped like real `kiri ps/inspect/stats/version/info`
// output (captured from Kiri 0.2.2), so insight and tray tests run offline.
const NOW = Date.parse('2026-11-28T18:10:00Z');
const ID_A = 'a'.repeat(64);
const ID_B = 'b'.repeat(64);
const ID_C = 'c'.repeat(64);
const ID_D = 'd'.repeat(64);

const labels = (name, service, template, instance) => ({
  'gamecomposer.managed': 'true',
  'gamecomposer.name': name,
  'gamecomposer.service': service,
  'gamecomposer.template': template,
  'gamecomposer.instance': instance,
  'gamecomposer.manifest': `/repo/templates/${template}/gamecomposer.yml`,
  'gamecomposer.project': '60bfb2764493',
});
const labelString = (object) => Object.entries(object).map(([k, v]) => `${k}=${v}`).join(',');

const containers = [
  { id: ID_A, name: 'gc-60bfb2764493-nes', state: 'running', ports: '127.0.0.1:51310->8080/tcp', labels: labels('nes-url-homebrew', 'nes', '01-nes-url-homebrew', '1'),
    inspect: { Status: 'running', Running: true, ExitCode: 0, Error: '', StartedAt: '2026-11-28T18:04:00Z', FinishedAt: '0001-01-01T00:00:00Z' },
    stats: { CPUPerc: '1.50%', MemUsage: '12MiB / 256MiB' } },
  { id: ID_B, name: 'gc-60bfb2764493_2-nes', state: 'running', ports: '127.0.0.1:51360->8080/tcp', labels: labels('nes-url-homebrew', 'nes', '01-nes-url-homebrew', '2'),
    inspect: { Status: 'running', Running: true, ExitCode: 0, Error: '', StartedAt: '2026-11-28T16:10:00Z', FinishedAt: '0001-01-01T00:00:00Z' },
    stats: { CPUPerc: '12.25%', MemUsage: '1GiB / 2GiB' } },
  { id: ID_C, name: 'gc-0ee78a83cead-snes', state: 'exited', ports: '', labels: labels('snes-url-homebrew', 'snes', '06-snes-url-homebrew', '1'),
    inspect: { Status: 'exited', Running: false, ExitCode: 143, Error: '', StartedAt: '2026-11-28T17:00:00Z', FinishedAt: '2026-11-28T17:30:00Z' } },
  { id: ID_D, name: 'gc-111111111111-gba', state: 'exited', ports: '', labels: labels('gba-demo', 'gba', '07-gba', '1'),
    inspect: { Status: 'exited', Running: false, ExitCode: 2, Error: '', StartedAt: '2026-11-28T17:50:00Z', FinishedAt: '2026-11-28T18:05:00Z' } },
];

function fakeKiri({ list = containers, failWith = null, statsFail = false } = {}) {
  const calls = [];
  async function run(binary, args) {
    calls.push(args);
    if (failWith) throw new Error(failWith);
    const [command] = args;
    if (command === 'version') {
      return JSON.stringify({ Version: '27.5.1', Components: [{ Name: 'Engine', Version: '27.5.1' }, { Name: 'Kiri', Version: '0.2.2' }] });
    }
    if (command === 'info') return JSON.stringify({ NCPU: 2, MemTotal: 8 * 1024 ** 3 });
    if (command === 'ps') {
      return list.map((c) => JSON.stringify({ ID: c.id, Names: c.name, State: c.state, Status: c.state, Ports: c.ports, Labels: labelString(c.labels) })).join('\n');
    }
    if (command === 'container') {
      const ids = args.slice(4);
      return JSON.stringify(list.filter((c) => ids.includes(c.id)).map((c) => ({ Id: c.id, Name: `/${c.name}`, State: c.inspect, Config: { Labels: c.labels } })));
    }
    if (command === 'stats') {
      if (statsFail) throw new Error('stats unsupported');
      const ids = args.slice(4);
      return list.filter((c) => ids.includes(c.id) && c.stats).map((c) => JSON.stringify({ Container: c.id, Name: c.name, ...c.stats })).join('\n');
    }
    if (command === 'stop' || command === 'rm' || command === 'logs') return `${args[args.length - 1]}\n`;
    throw new Error(`unexpected kiri ${args.join(' ')}`);
  }
  return { run, calls };
}

function fakeHost() {
  let tick = 0;
  return () => {
    tick += 1;
    return { cpuCount: 8, cpuPercent: tick > 1 ? 25 : null, memoryTotalBytes: 16 * 1024 ** 3, memoryUsedBytes: 8 * 1024 ** 3 };
  };
}

module.exports = { NOW, ID_A, ID_B, ID_C, ID_D, containers, fakeKiri, fakeHost };
