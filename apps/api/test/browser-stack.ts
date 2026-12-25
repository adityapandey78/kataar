// Everything the storefront's browser tests need behind it: throwaway stores, mail, storage for pictures, fake payment
// providers, the built API and worker, and the gate. Playwright starts it (apps/web/playwright.config.ts) and stops it with SIGTERM.
import { execFile, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { json } from 'node:stream/consumers';
import { fileURLToPath } from 'node:url';
import { DBOS } from '@dbos-inc/dbos-sdk';
import { Pool } from 'pg';
import { GenericContainer, Wait } from 'testcontainers';
import { startStores } from './containers.ts';
import { FAKE_RAZORPAY, FakePaymentProviders } from './fakes/payment-providers.ts';
import { FakeTurnstile } from './fakes/turnstile.ts';
import { startStorage } from './storage-container.ts';

const {
  API_URL = '',
  GATE_URL = '',
  WEB_URL = '',
  FAKE_PORT = '',
  MAILPIT_PORT = '',
  OPERATOR_PORT = '',
} = process.env;

const [stores, mailpit, fake, turnstile, storage] = await Promise.all([
  startStores(),
  new GenericContainer('axllent/mailpit:v1.35')
    .withExposedPorts({ container: 8025, host: Number(MAILPIT_PORT) }, 1025)
    .withWaitStrategy(Wait.forHttp('/readyz', 8025))
    .start(),
  FakePaymentProviders.start(Number(FAKE_PORT)),
  FakeTurnstile.start(),
  startStorage(),
]);
await DBOS.migrate(stores.ownerDatabaseUrl, { schemaName: 'dbos', applicationRole: 'kataar_app' });

// Kataar says yes to every organizer at once, or Explore would be empty. `unchecked-` is for tests about that yes
const owner = new Pool({ connectionString: stores.ownerDatabaseUrl });
await owner.query(`
  create function approve_store() returns trigger language plpgsql security definer as $$ begin
    insert into organizer_checks (org_id, state, asked_at, decided_at) values (new.id, 'approved', now(), now());
    return new;
  end $$;
  create trigger approve_store after insert on organization for each row when (new.slug not like 'unchecked-%') execute function approve_store();`);
await owner.end();

const GATE_SECRET = 'browser-tests-only-gate-0123456789abcdef';
const gate = spawn(process.execPath, ['src/main.ts'], {
  cwd: fileURLToPath(new URL('../../gate', import.meta.url)),
  stdio: 'inherit',
  env: {
    ...process.env,
    GATE_PORT: new URL(GATE_URL).port,
    WEB_URL,
    VALKEY_URL: stores.valkeyUrl,
    GATE_SECRET,
  },
});
const built = (file: string) =>
  spawn(process.execPath, [`dist/${file}`], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    stdio: 'inherit',
    env,
  });
const env = {
  ...process.env,
  NODE_ENV: 'test', // no sign-up limit: every test signs up an organizer from this one address
  RATE_LIMIT_PER_MINUTE: '0', // likewise: dozens of buyers and organizers share it (http-protections has its own test)
  PORT: new URL(API_URL).port,
  WEB_URL,
  DATABASE_URL: stores.databaseUrl,
  VALKEY_URL: stores.valkeyUrl,
  BETTER_AUTH_SECRET: 'browser-tests-only-0123456789abcdef',
  TICKET_SIGNING_KEY: 'a2F0YWFyLWxvY2FsLWRldi10aWNrZXQta2V5LTAwMDE',
  WEBHOOK_SIGNING_KEY: 'a2F0YWFyLWxvY2FsLWRldi13ZWJob29rLWtleS0wMDE',
  GATE_SECRET,
  SMTP_URL: `smtp://${mailpit.getHost()}:${mailpit.getMappedPort(1025)}`,
  MAIL_FROM: 'Kataar <test@kataar.local>',
  RAZORPAY_API_URL: fake.url,
  RAZORPAY_KEY_ID: FAKE_RAZORPAY.keyId,
  RAZORPAY_KEY_SECRET: FAKE_RAZORPAY.keySecret,
  RAZORPAY_WEBHOOK_SECRET: FAKE_RAZORPAY.webhookSecret,
  ...turnstile.env,
  ...storage.env,
  KAFKA_BROKERS: 'localhost:1', // none, and never the one of somebody's `pnpm dev`
};
const api = built('main.js');
// Without Kafka it checks pictures and does nothing else
const worker = built('worker.js');
/** `pnpm operator` for the tests: its words come as a JSON array. */
const operator = createServer((request, response) => {
  void json(request).then((words) =>
    execFile(
      process.execPath,
      ['dist/operator.js', ...(words as string[])],
      { cwd: fileURLToPath(new URL('..', import.meta.url)), env },
      (error, said, trouble) => response.writeHead(error ? 422 : 200).end(said || trouble),
    ),
  );
}).listen(Number(OPERATOR_PORT));

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => api.kill('SIGTERM'));
}
api.once('exit', () => {
  gate.kill('SIGTERM');
  worker.kill('SIGTERM');
  operator.close();
  void Promise.all([
    stores.stop(),
    mailpit.stop(),
    fake.close(),
    turnstile.close(),
    storage.stop(),
  ]).then(() => process.exit());
});
