import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from '@test/support.js';

/** A different documentation-range address for each use: every test counts from zero (Valkey is fresh per run). */
let addressesUsed = 0;
const clientAddress = () => `203.0.113.${++addressesUsed}`;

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
      expect((await testApp.http.inject({ method: 'GET', url: `/healthz?probe=${i}`, remoteAddress })).statusCode).toBe(200);
    }
  });

  it('never rate limits payment webhooks, which arrive from a few provider addresses at sale speed', async () => {
    const remoteAddress = clientAddress();
    for (let i = 0; i < 6; i++) {
      const res = await testApp.http.inject({ method: 'POST', url: '/v1/webhooks/razorpay', payload: {}, remoteAddress });
      // No provider is configured here, so the route answers 404; what matters is that it is never 429.
      expect(res.statusCode).toBe(404);
    }
  });

  it("limits organizers' own webhook routes, which only share their address with the payment ones", async () => {
    const remoteAddress = clientAddress();
    const ask = () => testApp.http.inject({ method: 'POST', url: '/v1/webhooks/0197b7a2-0000-7000-8000-000000000000/test', remoteAddress });
    for (let i = 0; i < 3; i++) expect((await ask()).statusCode).toBe(401);
    expect((await ask()).statusCode).toBe(429);
  });
});
