import { randomUUID } from 'node:crypto';
import { DBOS } from '@dbos-inc/dbos-sdk';
import type { Type } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import type { FastifyInstance, InjectOptions, LightMyRequestResponse } from 'fastify';
import type { Redis } from 'ioredis';
import { Client as Database, Pool } from 'pg';
import { expect, inject, vi } from 'vitest';
import type { OrgRole } from '@kataar/shared';
import { AppModule } from '@/app.module.js';
import { configureApp, createHttpAdapter } from '@/app.setup.js';
import { VALKEY } from '@/common/cache/valkey.module.js';
import { CLOCK } from '@/common/clock/clock.js';
import { MailService } from '@/common/mail/mail.service.js';
import type { Clock } from '@/common/types/clock.js';
import type { MailMessage } from '@/common/types/mail.js';
import { ENV, type Env } from '@/config/env.js';

export const WEB_ORIGIN = 'http://localhost:3100';
export const PASSWORD = 'correct-horse-battery-staple';

export const testEnv = (): Env => {
  return {
    NODE_ENV: 'test',
    PORT: 0,
    API_URL: 'http://localhost:4100',
    WEB_URL: WEB_ORIGIN,
    DATABASE_URL: inject('databaseUrl'),
    VALKEY_URL: inject('valkeyUrl'),
    BETTER_AUTH_SECRET: 'test-only-secret-0123456789abcdef0123456789',
    KAFKA_BROKERS: ['127.0.0.1:1'],
    TICKET_SIGNING_KEY: 'a2F0YWFyLWxvY2FsLWRldi10aWNrZXQta2V5LTAwMDE',
    WEBHOOK_SIGNING_KEY: 'a2F0YWFyLWxvY2FsLWRldi13ZWJob29rLWtleS0wMDE',
    GATE_SECRET: 'test-only-gate-secret-0123456789abcdef',
    SMTP_URL: 'smtp://localhost:1',
    MAIL_FROM: 'Kataar <test@kataar.local>',
    SUPPORT_EMAIL: 'help@kataar.test',
    RATE_LIMIT_PER_MINUTE: 0,
    PLATFORM_FEE_BPS: 200,
    DBOS_SCHEMA: 'dbos',
    RAZORPAY_API_URL: 'http://127.0.0.1:1',
    STRIPE_API_URL: 'http://127.0.0.1:1',
    TURNSTILE_API_URL: 'http://127.0.0.1:1',
    MEDIA_UPLOADS_BUCKET: 'uploads',
    MEDIA_PUBLIC_BUCKET: 'media',
  };
};

/** Collects outgoing mail instead of sending it. */
export class CapturedMail {
  readonly sent: MailMessage[] = [];

  send(message: MailMessage): Promise<void> {
    this.sent.push(message);
    return Promise.resolve();
  }

  linkSentTo(email: string): URL {
    const message = this.sent.findLast((m) => m.to === email);
    const link = message?.text.match(/https?:\/\/\S+/)?.[0];
    if (!link) {
      throw new Error(`No link mailed to ${email}`);
    }
    return new URL(link);
  }
}

/** Fails the first sends to an address, as a mail server does during an outage or for an unknown mailbox. */
export class FlakyMail extends CapturedMail {
  readonly failures = new Map<string, Error[]>();
  /** The first send to an address does not come back before this does. */
  readonly stuck = new Map<string, Promise<void>>();
  attempts = 0;

  override async send(message: MailMessage): Promise<void> {
    this.attempts++;
    const { to } = message;
    const answer = this.stuck.get(to);
    this.stuck.delete(to);
    await answer;
    const failure = this.failures.get(to)?.shift();
    if (failure) {
      throw failure;
    }
    await super.send(message);
  }

  to = (email: string) =>
    this.sent.filter((message) => message.to === email).map((message) => message.subject);
}

/** Real time plus an offset the test can move forward, e.g. past a hold's expiry. */
export class TestClock implements Clock {
  private offsetMs = 0;

  now(): Date {
    return new Date(Date.now() + this.offsetMs);
  }

  advance(seconds: number): void {
    this.offsetMs += seconds * 1000;
  }
}

export interface TestApp {
  app: NestFastifyApplication;
  http: FastifyInstance;
  mail: CapturedMail;
  clock: TestClock;
  /** What this API's connections are called in Postgres. */
  connectionName: string;
}

export const createTestApp = async (
  extraControllers: Type[] = [],
  envOverrides: Partial<Env> = {},
): Promise<TestApp> => {
  const mail = new CapturedMail();
  const clock = new TestClock();
  // Test files run side by side against one database, each with its own fake providers. DBOS lets any process of an
  // application run any of its queued or recovered workflows, so each test app gets its own workflow schema.
  const workflowSchema = `dbos_${randomUUID().replaceAll('-', '').slice(0, 16)}`;
  await DBOS.migrate(inject('ownerDatabaseUrl'), {
    schemaName: workflowSchema,
    applicationRole: 'kataar_app',
  });
  const env: Env = {
    ...testEnv(),
    DATABASE_URL: `${inject('databaseUrl')}?application_name=${workflowSchema}`,
    DBOS_SCHEMA: workflowSchema,
    ...envOverrides,
  };
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
    controllers: extraControllers,
  })
    .overrideProvider(ENV)
    .useValue(env)
    .overrideProvider(MailService)
    .useValue(mail)
    .overrideProvider(CLOCK)
    .useValue(clock)
    .compile();
  const app = moduleRef.createNestApplication<NestFastifyApplication>(createHttpAdapter(env), {
    rawBody: true,
  });
  configureApp(app);
  await app.init();
  const http = app.getHttpAdapter().getInstance();
  await http.ready();
  return { app, http, mail, clock, connectionName: workflowSchema };
};

/**
 * As in an outage, this API's client has no connection and waits for the next try. That is far away, so whoever asks Valkey without
 * looking first runs into the end of the test. What was in Valkey is still there afterwards.
 */
export const whileValkeyIsAway = async <Answer>(
  { app }: TestApp,
  meanwhile: () => Promise<Answer>,
): Promise<Answer> => {
  const valkey = app.get<Redis>(VALKEY);
  const { retryStrategy } = valkey.options;
  valkey.options.retryStrategy = () => 600_000;
  valkey.disconnect(true);
  await vi.waitFor(() => expect(valkey.status).toBe('reconnecting'));
  try {
    return await meanwhile();
  } finally {
    valkey.options.retryStrategy = retryStrategy;
    valkey.disconnect();
    await valkey.connect();
  }
};

/**
 * Does `meanwhile` while `hold` stands still between its first checks and its insert. `hold` has to ask for standing places: only their
 * price is read from the table that is locked here, so a hold of seats gets through in the meantime.
 */
export const whileHoldIsHalfway = async <Answer>(
  { connectionName }: TestApp,
  hold: () => Promise<Answer>,
  meanwhile: () => Promise<unknown>,
): Promise<Answer> => {
  const someone = new Database({ connectionString: inject('ownerDatabaseUrl') });
  await someone.connect();
  try {
    await someone.query('begin; lock table event_sections in access exclusive mode');
    const halfway = hold();
    // By name, because other test files may wait for the same lock
    await vi.waitFor(async () => {
      const { rows } = await someone.query(
        'select 1 from pg_stat_activity where application_name = $1 and pg_backend_pid() = any(pg_blocking_pids(pid))',
        [connectionName],
      );
      expect(rows).not.toHaveLength(0);
    }, 5_000);
    await meanwhile();
    await someone.query('commit');
    return await halfway;
  } finally {
    await someone.end();
  }
};

/** A browser-like client: keeps the session cookie and sends the web app's Origin. */
export class Client {
  private readonly cookies = new Map<string, string>();

  constructor(private readonly http: FastifyInstance) {}

  /** Who this is, also for an API in another process. */
  get headers(): Record<string, string> {
    const cookie = [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; ');
    return { origin: WEB_ORIGIN, ...(cookie && { cookie }) };
  }

  async request(
    method: NonNullable<InjectOptions['method']>,
    url: string,
    options: { body?: object; headers?: Record<string, string> } = {},
  ): Promise<LightMyRequestResponse> {
    const res = await this.http.inject({
      method,
      url,
      payload: options.body,
      headers: { ...this.headers, ...options.headers },
    });
    for (const header of [res.headers['set-cookie'] ?? []].flat()) {
      const [pair = ''] = header.split(';');
      const separator = pair.indexOf('=');
      this.cookies.set(pair.slice(0, separator), pair.slice(separator + 1));
    }
    return res;
  }
}

export const uniqueEmail = (label: string): string => {
  return `${label}-${randomUUID().slice(0, 8)}@example.test`;
};

/** A new person with a name, signed in the way the web app does it. */
export const signUp = async (t: TestApp, email: string, name: string): Promise<Client> => {
  const client = await signInWithCode(t, email);
  await client.request('POST', '/v1/auth/update-user', { body: { name } });
  return client;
};

/** Gives an address a password through the mailed link, which ends every session it has. */
export const setPassword = async (
  t: TestApp,
  email: string,
  newPassword = PASSWORD,
): Promise<void> => {
  const client = new Client(t.http);
  await client.request('POST', '/v1/auth/request-password-reset', { body: { email } });
  const token = new URLSearchParams(t.mail.linkSentTo(email).hash.slice(1)).get('token');
  const res = await client.request('POST', '/v1/auth/reset-password', {
    body: { token, newPassword },
  });
  if (res.statusCode !== 200) {
    throw new Error(`Setting a password failed: ${res.statusCode} ${res.body}`);
  }
};

/** The code in the last sign-in mail to this address. */
export const signInCodeFor = (t: TestApp, email: string): string => {
  const code = t.mail.sent.findLast((m) => m.to === email)?.text.match(/\b\d{8}\b/)?.[0];
  if (!code) {
    throw new Error(`No sign-in code mailed to ${email}`);
  }
  return code;
};

/** Signs in with an emailed code, which creates the account on first use. */
export const signInWithCode = async (t: TestApp, email = uniqueEmail('buyer')): Promise<Client> => {
  const client = new Client(t.http);
  await client.request('POST', '/v1/auth/email-otp/send-verification-otp', {
    body: { email, type: 'sign-in' },
  });
  const res = await client.request('POST', '/v1/auth/sign-in/email-otp', {
    body: { email, otp: signInCodeFor(t, email) },
  });
  if (res.statusCode !== 200) {
    throw new Error(`Sign-in failed: ${res.statusCode} ${res.body}`);
  }
  return client;
};

/** Inserts organizations directly as the schema owner (bypassing the API) for database-level tests. */
export const seedOrganizations = async (count: number): Promise<string[]> => {
  const pool = new Pool({ connectionString: inject('ownerDatabaseUrl') });
  try {
    const ids: string[] = [];
    for (let i = 0; i < count; i++) {
      const id = randomUUID();
      await pool.query(
        'insert into organization (id, name, slug, created_at) values ($1, $2, $3, now())',
        [id, `Org ${id.slice(0, 8)}`, `org-${id}`],
      );
      ids.push(id);
    }
    return ids;
  } finally {
    await pool.end();
  }
};

export interface Organizer {
  owner: Client;
  orgId: string;
  /** The organization's name in storefront URLs. */
  slug: string;
  /** For clients outside this process, such as an API started as a child process. */
  apiKey: string;
  /** Calls the API as this organization's API key. */
  api: (
    method: NonNullable<InjectOptions['method']>,
    url: string,
    body?: object,
    headers?: Record<string, string>,
  ) => Promise<LightMyRequestResponse>;
}

/** An owner with a fresh organization and an API key for it. */
export const createOrganizer = async (t: TestApp, label = 'organizer'): Promise<Organizer> => {
  const owner = await signUp(t, uniqueEmail(label), `${label} owner`);
  const slug = `${label}-${randomUUID().slice(0, 8)}`;
  const org = await owner.request('POST', '/v1/auth/organization/create', {
    body: { name: `${label} org`, slug },
  });
  const orgId = org.json<{ id: string }>().id;
  const key = await owner.request('POST', '/v1/api-keys', { body: { name: 'tests' } });
  const apiKey = key.json<{ key: string }>().key;
  const api: Organizer['api'] = (method, url, body, headers = {}) =>
    t.http.inject({
      method,
      url,
      payload: body,
      headers: { authorization: `Bearer ${apiKey}`, ...headers },
    });
  return { owner, orgId, slug, apiKey, api };
};

/** Kataar has said yes to them, so Explore shows what they sell. */
export const approve = async (...organizers: Pick<Organizer, 'orgId'>[]): Promise<void> => {
  await ownerQuery(
    `insert into organizer_checks (org_id, state, asked_at, decided_at) select unnest($1::uuid[]), 'approved', now(), now()
     on conflict (org_id) do update set state = 'approved', reason = null, decided_at = now()`,
    [organizers.map(({ orgId }) => orgId)],
  );
};

/** Invites a new user to the organizer's org and returns them signed in, acting in that org. */
export const inviteMember = async (
  t: TestApp,
  organizer: Organizer,
  role: OrgRole = 'gate_staff',
  email = uniqueEmail(role),
): Promise<Client> => {
  await organizer.owner.request('POST', '/v1/auth/organization/invite-member', {
    body: { email, role },
  });
  const invitationId = t.mail.linkSentTo(email).pathname.split('/').pop() ?? '';
  const member = await signUp(t, email, `The ${role}`);
  const accepted = await member.request('POST', '/v1/auth/organization/accept-invitation', {
    body: { invitationId },
  });
  if (accepted.statusCode !== 200) {
    throw new Error(`Joining failed: ${accepted.statusCode} ${accepted.body}`);
  }
  return member;
};

/** Runs one statement as the schema owner (bypassing row-level security), to set up or inspect state directly. */
export const ownerQuery = async <Row extends Record<string, unknown>>(
  text: string,
  values: unknown[] = [],
): Promise<Row[]> => {
  const pool = new Pool({ connectionString: inject('ownerDatabaseUrl') });
  try {
    return (await pool.query<Row>(text, values)).rows;
  } finally {
    await pool.end();
  }
};

/** The Postgres error code anywhere in an error's cause chain. */
export const pgCode = (error: unknown): string | undefined => {
  for (let current = error; current instanceof Error; current = current.cause) {
    if ('code' in current && typeof current.code === 'string') {
      return current.code;
    }
  }
  return undefined;
};
