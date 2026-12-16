import { randomUUID } from 'node:crypto';
import type { Type } from '@nestjs/common';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import type { FastifyInstance, InjectOptions, LightMyRequestResponse } from 'fastify';
import { Pool } from 'pg';
import { inject } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { type MailMessage, MailService } from '../src/common/mail/mail.service.js';
import { ENV, type Env } from '../src/config/env.js';

export const WEB_ORIGIN = 'http://localhost:3100';
export const PASSWORD = 'correct-horse-battery-staple';

export function testEnv(): Env {
  return {
    NODE_ENV: 'test',
    PORT: 0,
    API_URL: 'http://localhost:4100',
    WEB_URL: WEB_ORIGIN,
    DATABASE_URL: inject('databaseUrl'),
    VALKEY_URL: inject('valkeyUrl'),
    BETTER_AUTH_SECRET: 'test-only-secret-0123456789abcdef0123456789',
    SMTP_URL: 'smtp://localhost:1',
    MAIL_FROM: 'Kataar <test@kataar.local>',
  };
}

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
    if (!link) throw new Error(`No link mailed to ${email}`);
    return new URL(link);
  }
}

export interface TestApp {
  app: NestFastifyApplication;
  http: FastifyInstance;
  mail: CapturedMail;
}

export async function createTestApp(extraControllers: Type[] = []): Promise<TestApp> {
  const mail = new CapturedMail();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule], controllers: extraControllers })
    .overrideProvider(ENV)
    .useValue(testEnv())
    .overrideProvider(MailService)
    .useValue(mail)
    .compile();
  const app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  configureApp(app);
  await app.init();
  const http = app.getHttpAdapter().getInstance();
  await http.ready();
  return { app, http, mail };
}

/** A browser-like client: keeps the session cookie and sends the web app's Origin. */
export class Client {
  private readonly cookies = new Map<string, string>();

  constructor(private readonly http: FastifyInstance) {}

  async request(
    method: NonNullable<InjectOptions['method']>,
    url: string,
    options: { body?: object; headers?: Record<string, string> } = {},
  ): Promise<LightMyRequestResponse> {
    const cookie = [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; ');
    const res = await this.http.inject({
      method,
      url,
      payload: options.body,
      headers: { origin: WEB_ORIGIN, ...(cookie ? { cookie } : {}), ...options.headers },
    });
    for (const header of [res.headers['set-cookie'] ?? []].flat()) {
      const [pair = ''] = header.split(';');
      const separator = pair.indexOf('=');
      this.cookies.set(pair.slice(0, separator), pair.slice(separator + 1));
    }
    return res;
  }
}

export function uniqueEmail(label: string): string {
  return `${label}-${randomUUID().slice(0, 8)}@example.test`;
}

/** Signs up, follows the emailed verification link (which signs the user in) and returns the client. */
export async function signUpVerified(t: TestApp, email: string, name: string): Promise<Client> {
  const client = new Client(t.http);
  const signUp = await client.request('POST', '/v1/auth/sign-up/email', { body: { email, password: PASSWORD, name } });
  if (signUp.statusCode !== 200) throw new Error(`Sign-up failed: ${signUp.statusCode} ${signUp.body}`);
  const link = t.mail.linkSentTo(email);
  const verify = await client.request('GET', link.pathname + link.search);
  if (verify.statusCode !== 302) throw new Error(`Verification failed: ${verify.statusCode} ${verify.body}`);
  return client;
}

/** Inserts organizations directly as the schema owner (bypassing the API) for database-level tests. */
export async function seedOrganizations(count: number): Promise<string[]> {
  const pool = new Pool({ connectionString: inject('ownerDatabaseUrl') });
  try {
    const ids: string[] = [];
    for (let i = 0; i < count; i++) {
      const id = randomUUID();
      await pool.query('insert into organization (id, name, slug, created_at) values ($1, $2, $3, now())', [
        id,
        `Org ${id.slice(0, 8)}`,
        `org-${id}`,
      ]);
      ids.push(id);
    }
    return ids;
  } finally {
    await pool.end();
  }
}
