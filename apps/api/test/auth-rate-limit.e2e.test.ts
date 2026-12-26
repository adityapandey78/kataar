import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from '@test/support.js';

// The auth library allows 3 sign-in attempts per 10 seconds per client. Tests run with it off, so this app turns it on.
const ATTEMPTS_ALLOWED = 3;

let nextAddress = Math.floor(Math.random() * 200);
const clientAddress = () => `198.51.100.${(nextAddress++ % 250) + 1}`;

describe('sign-in rate limit (e2e)', () => {
  let testApp: TestApp;

  beforeAll(async () => {
    testApp = await createTestApp([], {
      NODE_ENV: 'development',
      TRUSTED_PROXIES: ['10.0.0.0/8'],
    });
  });

  afterAll(() => testApp.app.close());

  const signIn = (remoteAddress: string, headers: Record<string, string> = {}) =>
    testApp.http.inject({
      method: 'POST',
      url: '/v1/auth/sign-in/email',
      remoteAddress,
      headers,
      payload: { email: 'nobody@kataar.test', password: 'wrong-password-123' },
    });

  const useUpAttempts = async (
    remoteAddress: string,
    headers?: Record<string, string>,
  ): Promise<void> => {
    for (let i = 0; i < ATTEMPTS_ALLOWED; i++) {
      expect((await signIn(remoteAddress, headers)).statusCode).not.toBe(429);
    }
  };

  it('limits each client on its own: one client hitting the limit does not lock out another', async () => {
    const attacker = clientAddress();
    await useUpAttempts(attacker);

    expect((await signIn(attacker)).statusCode).toBe(429);
    expect((await signIn(clientAddress())).statusCode).not.toBe(429);
  });

  it('cannot be dodged by sending a made-up X-Forwarded-For on each attempt', async () => {
    const attacker = clientAddress();
    await useUpAttempts(attacker);

    expect((await signIn(attacker, { 'x-forwarded-for': '192.0.2.99' })).statusCode).toBe(429);
  });

  it('limits each client behind a load balancer on its own', async () => {
    const loadBalancer = '10.0.0.1';
    const attacker = { 'x-forwarded-for': clientAddress() };
    await useUpAttempts(loadBalancer, attacker);

    expect((await signIn(loadBalancer, attacker)).statusCode).toBe(429);
    const somebodyElse = { 'x-forwarded-for': clientAddress() };
    expect((await signIn(loadBalancer, somebodyElse)).statusCode).not.toBe(429);
  });
});
