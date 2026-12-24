// Everything the storefront's browser tests need behind it: throwaway stores, mail, fake payment providers and the
// built API and the gate. Playwright starts it (apps/web/playwright.config.ts) and stops it with SIGTERM.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DBOS } from '@dbos-inc/dbos-sdk';
import { GenericContainer, Wait } from 'testcontainers';
import { startStores } from './containers.ts';
import { FAKE_RAZORPAY, FakePaymentProviders } from './fakes/payment-providers.ts';
import { FakeTurnstile } from './fakes/turnstile.ts';

const { API_URL = '', GATE_URL = '', WEB_URL = '', FAKE_PORT = '', MAILPIT_PORT = '' } = process.env;

const [stores, mailpit, fake, turnstile] = await Promise.all([
  startStores(),
  new GenericContainer('axllent/mailpit:v1.35')
    .withExposedPorts({ container: 8025, host: Number(MAILPIT_PORT) }, 1025)
    .withWaitStrategy(Wait.forHttp('/readyz', 8025))
    .start(),
  FakePaymentProviders.start(Number(FAKE_PORT)),
  FakeTurnstile.start(),
]);
await DBOS.migrate(stores.ownerDatabaseUrl, { schemaName: 'dbos', applicationRole: 'kataar_app' });

const GATE_SECRET = 'browser-tests-only-gate-0123456789abcdef';
const gate = spawn(process.execPath, ['src/main.ts'], {
  cwd: fileURLToPath(new URL('../../gate', import.meta.url)),
  stdio: 'inherit',
  env: { ...process.env, GATE_PORT: new URL(GATE_URL).port, WEB_URL, VALKEY_URL: stores.valkeyUrl, GATE_SECRET },
});
const api = spawn(process.execPath, ['dist/main.js'], {
  cwd: fileURLToPath(new URL('..', import.meta.url)),
  stdio: 'inherit',
  env: {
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
  },
});

for (const signal of ['SIGTERM', 'SIGINT'] as const) process.once(signal, () => api.kill('SIGTERM'));
api.once('exit', () => {
  gate.kill('SIGTERM');
  void Promise.all([stores.stop(), mailpit.stop(), fake.close(), turnstile.close()]).then(() => process.exit());
});
