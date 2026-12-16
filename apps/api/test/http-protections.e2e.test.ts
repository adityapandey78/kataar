import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from './support.js';

/** A fresh documentation-range address per run, so counters left in Valkey by an earlier run never interfere. */
const clientAddress = () => `203.0.113.${Math.floor(Math.random() * 250) + 1}`;

describe('HTTP protections (e2e)', () => {
  let testApp: TestApp;

  beforeAll(async () => {
    testApp = await createTestApp([], { RATE_LIMIT_PER_MINUTE: 3 });
  });

  afterAll(() => testApp.app.close());

  it('sends security headers on successful and failed responses', async () => {
    for (const url of ['/healthz', '/v1/me']) {
      const res = await testApp.http.inject({ method: 'GET', url, remoteAddress: clientAddress() });
      expect(res.headers).toMatchObject({ 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY' });
    }
  });

  it('answers 429 with Retry-After once one address passes its per-minute limit', async () => {
    const remoteAddress = clientAddress();
    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) statuses.push((await testApp.http.inject({ method: 'GET', url: '/v1/me', remoteAddress })).statusCode);

    expect(statuses).toEqual([401, 401, 401, 429]);
    const limited = await testApp.http.inject({ method: 'GET', url: '/v1/me', remoteAddress });
    expect(limited.json()).toMatchObject({ statusCode: 429, code: 'rate_limited' });
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('never rate limits health checks, which load balancers call constantly', async () => {
    const remoteAddress = clientAddress();
    for (let i = 0; i < 6; i++) {
      expect((await testApp.http.inject({ method: 'GET', url: '/healthz', remoteAddress })).statusCode).toBe(200);
    }
  });
});
