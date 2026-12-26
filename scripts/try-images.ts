// Runs the images as production does: brings a database up to date, waits until each of them answers, and stops them again.
import { execFileSync, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';

process.chdir(new URL('..', import.meta.url).pathname);
const OURS = ['api', 'worker', 'gate', 'web'];
/** 143 is how Next says that it ended because it was asked to. */
const HEARD_THE_SIGNAL = [0, 143];

const env = { ...process.env, KEY_FOR_ONCE: randomBytes(32).toString('base64url') };

const COMPOSE = ['compose', '--file', 'infra/images/compose.yml'];
const compose = (...words: string[]): string =>
  execFileSync('docker', [...COMPOSE, ...words], {
    encoding: 'utf8',
    env,
    stdio: ['ignore', 'pipe', 'inherit'],
  });

/** Asks from the worker, as a neighbour does and not from inside, and says what is wrong. A page that comes without its scripts and styles is no page. */
const LOOK_AROUND = `
  const { toolPaths, whatIsMissing } = await import('/app/apps/api/dist/worker/helpers/video-tools.js');
  const missing = await whatIsMissing(toolPaths(process.env), new AbortController().signal);
  if (missing) console.log('worker: ' + missing);

  const ask = async (url) => {
    const answer = await fetch(url);
    if (!answer.ok) console.log(url + ' answers ' + answer.status);
    return answer.text();
  };
  await ask('http://gate:4200/readyz');
  // The API works without Valkey, and says so here only
  const { checks } = JSON.parse(await ask('http://api:4100/readyz'));
  if (!checks.valkey) console.log('api: does not reach Valkey');
  const page = await ask('http://web:3100/explore');
  const files = page.match(/\\/_next\\/static\\/[^"\\\\]+\\.(?:css|js)/g) ?? [];
  if (files.length === 0) console.log('web: a page without scripts and styles');
  await Promise.all([...new Set(files)].map((file) => ask('http://web:3100' + file)));
`;

const problems: string[] = [];
try {
  compose('build');
  compose('up', '--detach', '--wait', '--wait-timeout', '120', ...OURS);

  const look = ['node', '--input-type=module', '--eval', LOOK_AROUND];
  problems.push(
    ...compose('exec', '-T', 'worker', ...look)
      .split('\n')
      .filter(Boolean),
  );

  const withoutAddress = ['run', '--rm', '--no-deps', '--env', 'GATE_URL=', 'web'];
  const { status } = spawnSync('docker', [...COMPOSE, ...withoutAddress], { env, timeout: 30_000 });
  if (status !== 1) {
    problems.push('web: starts although one of its addresses is missing');
  }

  compose('stop', ...OURS);
  // One that does not hear the signal is killed after half a minute, and with it whatever it was doing
  for (const service of OURS) {
    const { ExitCode: code } = JSON.parse(compose('ps', '--all', '--format', 'json', service));
    if (!HEARD_THE_SIGNAL.includes(code)) {
      problems.push(`${service}: ended with ${code} when it was asked to stop`);
    }
  }
} catch (error) {
  problems.push(error instanceof Error ? error.message : String(error));
  process.stderr.write(compose('logs', '--tail', '50', ...OURS));
} finally {
  compose('down', '--volumes');
}

for (const problem of problems) {
  process.stderr.write(`${problem}\n`);
}
process.stdout.write(`Images: ${OURS.length}, ${problems.length} problems\n`);
process.exitCode = problems.length > 0 ? 1 : 0;
