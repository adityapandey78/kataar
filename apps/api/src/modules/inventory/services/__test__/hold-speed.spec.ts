import { setTimeout as sleep } from 'node:timers/promises';
import type { Redis } from 'ioredis';
import { describe, expect, it, vi } from 'vitest';
import { roomKeys } from '@kataar/shared';
import { HoldSpeed } from '@/modules/inventory/services/hold-speed.js';

const measured = () => {
  const call = vi.fn<(...parts: unknown[]) => Promise<number[]>>(async () => [1]);
  const speed = new HoldSpeed({ call } as unknown as Redis);
  /** What was written since the last report, by key. */
  const report = async () => {
    call.mockClear();
    await speed.report();
    return Object.fromEntries(call.mock.calls.map((parts) => [parts[1], Number(parts.at(-1))]));
  };
  return { speed, report };
};

describe('how long holds take', () => {
  it('is told for each event by itself, and only for the time since the last report', async () => {
    const { speed, report } = measured();
    await speed.measure('slow', () => sleep(80));
    await speed.measure('quick', async () => undefined);
    const written = await report();
    expect(written[roomKeys('slow').holdSpeed]).toBeGreaterThanOrEqual(79);
    expect(written[roomKeys('quick').holdSpeed]).toBeLessThan(79);
    expect(await report()).toEqual({});
  });

  it('counts a hold that failed as well', async () => {
    const { speed, report } = measured();
    await expect(
      speed.measure('event', () => Promise.reject(new Error('Postgres is slow'))),
    ).rejects.toThrow('Postgres is slow');
    expect(Object.keys(await report())).toEqual([roomKeys('event').holdSpeed]);
  });
});
