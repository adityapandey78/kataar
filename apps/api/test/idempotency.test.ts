import {
  BadRequestException,
  Body,
  type CanActivate,
  Controller,
  type ExecutionContext,
  Injectable,
  Post,
  UseGuards,
} from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { AuthedRequest } from '../src/common/types/principal.js';
import { createTestApp, seedOrganizations, type TestApp } from './support.js';

/** Stands in for PrincipalGuard: the org comes from a test header. */
@Injectable()
class TestOrgGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    req.principal = { kind: 'api_key', keyId: 'test', orgId: String(req.headers['x-test-org']) };
    return true;
  }
}

let calls = 0;

@Controller('test/charges')
@UseGuards(TestOrgGuard)
class ChargesProbeController {
  @Post()
  create(@Body() body: { amount: number }) {
    calls++;
    return { charge: calls, amount: body.amount };
  }

  @Post('declined')
  declined() {
    calls++;
    throw new BadRequestException('Card declined');
  }

  @Post('crash')
  crash() {
    calls++;
    throw new Error('database went away');
  }

  @Post('slow')
  async slow() {
    calls++;
    await new Promise((resolve) => setTimeout(resolve, 300));
    return { ok: true };
  }
}

describe('Idempotency-Key', () => {
  let t: TestApp;
  let orgA: string;
  let orgB: string;

  const post = (url: string, org: string, key: string | undefined, body: object = {}) =>
    t.http.inject({
      method: 'POST',
      url,
      payload: body,
      headers: { 'x-test-org': org, ...(key === undefined ? {} : { 'idempotency-key': key }) },
    });

  beforeAll(async () => {
    t = await createTestApp([ChargesProbeController]);
    [orgA = '', orgB = ''] = await seedOrganizations(2);
  });

  afterAll(() => t.app.close());

  beforeEach(() => {
    calls = 0;
  });

  it('runs a retried request once and replays the stored response', async () => {
    const first = await post('/test/charges', orgA, 'retry-1', { amount: 500 });
    const retry = await post('/test/charges', orgA, 'retry-1', { amount: 500 });

    expect(calls).toBe(1);
    expect(first.statusCode).toBe(201);
    expect(retry.statusCode).toBe(201);
    expect(retry.json()).toEqual(first.json());
    expect(retry.headers['idempotent-replayed']).toBe('true');
    expect(first.headers['idempotent-replayed']).toBeUndefined();
  });

  it('rejects the same key with a different body', async () => {
    await post('/test/charges', orgA, 'reuse-1', { amount: 500 });
    const reused = await post('/test/charges', orgA, 'reuse-1', { amount: 900 });

    expect(reused.statusCode).toBe(422);
    expect(calls).toBe(1);
  });

  it('runs every request when no key is sent', async () => {
    await post('/test/charges', orgA, undefined, { amount: 1 });
    await post('/test/charges', orgA, undefined, { amount: 1 });

    expect(calls).toBe(2);
  });

  it('replays client errors without running the handler again', async () => {
    const first = await post('/test/charges/declined', orgA, 'declined-1');
    const retry = await post('/test/charges/declined', orgA, 'declined-1');

    expect([first.statusCode, retry.statusCode]).toEqual([400, 400]);
    expect(retry.json()).toEqual(first.json());
    expect(calls).toBe(1);
  });

  it('lets a retry run again after a server error', async () => {
    const first = await post('/test/charges/crash', orgA, 'crash-1');
    const retry = await post('/test/charges/crash', orgA, 'crash-1');

    expect([first.statusCode, retry.statusCode]).toEqual([500, 500]);
    expect(calls).toBe(2);
  });

  it('answers 409 to a concurrent duplicate while the first is still running', async () => {
    const [a, b] = await Promise.all([
      post('/test/charges/slow', orgA, 'slow-1'),
      post('/test/charges/slow', orgA, 'slow-1'),
    ]);

    expect([a.statusCode, b.statusCode].toSorted()).toEqual([201, 409]);
    expect(calls).toBe(1);
  });

  it('scopes keys to the organization', async () => {
    await post('/test/charges', orgA, 'shared-key', { amount: 5 });
    const otherOrg = await post('/test/charges', orgB, 'shared-key', { amount: 5 });

    expect(otherOrg.headers['idempotent-replayed']).toBeUndefined();
    expect(calls).toBe(2);
  });

  it('rejects an oversized key', async () => {
    const res = await post('/test/charges', orgA, 'k'.repeat(256));

    expect(res.statusCode).toBe(400);
    expect(calls).toBe(0);
  });
});
