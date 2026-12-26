import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { describe, expect, it } from 'vitest';
import { loadEnv } from '@/config/env.js';

const required = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgres://kataar_app:kataar_app@localhost:5432/kataar',
  VALKEY_URL: 'redis://localhost:6379',
  TICKET_SIGNING_KEY: 'a2F0YWFyLWxvY2FsLWRldi10aWNrZXQta2V5LTAwMDE',
  WEBHOOK_SIGNING_KEY: 'a2F0YWFyLWxvY2FsLWRldi13ZWJob29rLWtleS0wMDE',
  GATE_SECRET: 'g'.repeat(32),
  BETTER_AUTH_SECRET: 'a-test-secret-that-is-long-enough-0123456789',
  SMTP_URL: 'smtp://localhost:1025',
  MAIL_FROM: 'Kataar <test@kataar.local>',
  API_URL: 'http://localhost:4000',
  WEB_URL: 'http://localhost:3000',
};

describe('loadEnv: payments', () => {
  it('enables no provider and charges 2% by default', () => {
    const env = loadEnv(required);
    expect(env).toMatchObject({
      PLATFORM_FEE_BPS: 200,
      DBOS_SCHEMA: 'dbos',
      RAZORPAY_API_URL: 'https://api.razorpay.com',
    });
    expect(env.RAZORPAY_KEY_ID).toBeUndefined();
  });

  it('accepts a provider with all of its credentials', () => {
    expect(() =>
      loadEnv({ ...required, STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: 'whsec_x' }),
    ).not.toThrow();
  });

  it.each([
    ['Razorpay', { RAZORPAY_KEY_ID: 'rzp_test_x', RAZORPAY_KEY_SECRET: 'secret' }],
    ['Stripe', { STRIPE_SECRET_KEY: 'sk_test_x' }],
    ['Turnstile', { TURNSTILE_SITE_KEY: 'site_key' }],
    [
      'Picture storage',
      {
        MEDIA_STORAGE_URL: 'http://localhost:8343',
        MEDIA_STORAGE_KEY_ID: 'id',
        MEDIA_STORAGE_SECRET: 'secret',
      },
    ],
  ])('refuses to start with only some of the %s credentials', (name, credentials) => {
    expect(() => loadEnv({ ...required, ...credentials })).toThrow(
      `${name} needs all of its credentials, or none`,
    );
  });

  it.each(['-1', '2001', '1.5'])('refuses a platform fee of %s basis points', (fee) => {
    expect(() => loadEnv({ ...required, PLATFORM_FEE_BPS: fee })).toThrow(/PLATFORM_FEE_BPS/);
  });

  it('refuses a workflow schema name that is not a plain identifier', () => {
    expect(() => loadEnv({ ...required, DBOS_SCHEMA: 'dbos; drop table x' })).toThrow(
      /DBOS_SCHEMA/,
    );
  });
});

describe('loadEnv: the address people write to', () => {
  // What production asks for besides
  const production = { ...required, NODE_ENV: 'production' };

  it('has one that is caught on this machine, and does not take it for real', () => {
    expect(loadEnv(required).SUPPORT_EMAIL).toBe('help@kataar.test');
    expect(() => loadEnv(production)).toThrow(/an address that somebody reads/);
    expect(() => loadEnv({ ...production, SUPPORT_EMAIL: 'help@kataar.example' })).not.toThrow(
      /an address that somebody reads/,
    );
  });
});

describe('loadEnv: keys', () => {
  const example = parseEnv(
    readFileSync(new URL('../../../../../.env.example', import.meta.url), 'utf8'),
  );
  const ours = ['BETTER_AUTH_SECRET', 'GATE_SECRET', 'TICKET_SIGNING_KEY', 'WEBHOOK_SIGNING_KEY'];
  const production = {
    ...example,
    SUPPORT_EMAIL: 'help@kataar.example',
    TRUSTED_PROXIES: 'none',
    ...Object.fromEntries(ours.map((name) => [name, 'k'.repeat(43)])),
  };
  /** As a container has it: the image says that this is production, unless the settings say something else. */
  const inContainer = (settings: Record<string, string | undefined>) => () =>
    loadEnv({ NODE_ENV: 'production', ...settings });

  it('starts in production with keys of its own', () => {
    expect(inContainer(production)).not.toThrow();
  });

  it.each(ours)('refuses the %s that everybody can read in .env.example', (name) => {
    expect(inContainer({ ...production, [name]: example[name] })).toThrow(name);
  });
});

describe('loadEnv: what stands in front of the API', () => {
  it('trusts nobody by default, and otherwise the addresses and networks it is given', () => {
    expect(loadEnv(required).TRUSTED_PROXIES).toBeUndefined();
    expect(loadEnv({ ...required, TRUSTED_PROXIES: 'none' }).TRUSTED_PROXIES).toEqual([]);
    expect(
      loadEnv({ ...required, TRUSTED_PROXIES: '10.0.0.0/8, 192.0.2.7,2001:db8::/32' })
        .TRUSTED_PROXIES,
    ).toEqual(['10.0.0.0/8', '192.0.2.7', '2001:db8::/32']);
  });

  it.each(['everybody', '10.0.0.0/33', '0.0.0.0/0', '10.0.0.0/8,::/0', ''])(
    'refuses "%s", which would let visitors choose their own address, or means nothing',
    (proxies) => {
      expect(() => loadEnv({ ...required, TRUSTED_PROXIES: proxies })).toThrow(/TRUSTED_PROXIES/);
    },
  );

  it('does not start in production before somebody has said it, or a whole sale would share one limit', () => {
    const production = {
      ...required,
      NODE_ENV: 'production',
      SUPPORT_EMAIL: 'help@kataar.example',
    };
    expect(() => loadEnv(production)).toThrow(/TRUSTED_PROXIES/);
    expect(() => loadEnv({ ...production, TRUSTED_PROXIES: 'none' })).not.toThrow(
      /TRUSTED_PROXIES/,
    );
  });
});
