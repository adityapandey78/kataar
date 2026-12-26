import type { Redis } from 'ioredis';
import { describe, expect, it } from 'vitest';
import { assertNotTooOften } from '@/common/http/rate-limit.js';

/** Valkey in which somebody has already asked `count` times. */
const askedBefore = (count: number) => {
  const transaction = {
    incr: () => transaction,
    expire: () => transaction,
    exec: () => Promise.resolve([[null, count + 1]]),
  };
  return {
    status: 'ready',
    multi: () => transaction,
    ttl: () => Promise.resolve(42),
  } as unknown as Redis;
};

describe('assertNotTooOften', () => {
  const report = { key: 'report:10.0.0.1', limit: 5, message: 'Try again in an hour.' };
  const ask = (count: number, perMinute: number) =>
    assertNotTooOften(askedBefore(count), { RATE_LIMIT_PER_MINUTE: perMinute }, report);

  it('lets the last one within the limit through, and refuses the next', async () => {
    await expect(ask(4, 1200)).resolves.toBeUndefined();
    await expect(ask(5, 1200)).rejects.toMatchObject({
      status: 429,
      response: { code: 'rate_limited', message: 'Try again in an hour.' },
    });
  });

  it('is off where all limits are off', async () => {
    await expect(ask(5, 0)).resolves.toBeUndefined();
  });
});
