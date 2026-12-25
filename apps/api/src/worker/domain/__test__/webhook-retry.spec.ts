import { describe, expect, it } from 'vitest';
import { nextTryAt } from '@/worker/domain/webhook-retry.js';

const createdAt = new Date('2027-01-01T00:00:00Z');
const seconds = (from: Date, to: Date | null) =>
  to ? (to.getTime() - from.getTime()) / 1000 : null;

describe('when a webhook is tried again', () => {
  it.each([
    [1, 5],
    [2, 20],
    [3, 80],
    [4, 320],
    [9, 43_200],
    [400, 43_200],
  ])('after %i failures: %i seconds', (tries, wait) => {
    expect(seconds(createdAt, nextTryAt({ tries, createdAt, now: createdAt, random: 0 }))).toBe(
      wait,
    );
    expect(
      seconds(createdAt, nextTryAt({ tries, createdAt, now: createdAt, random: 0.5 })),
    ).toBeCloseTo(wait * 1.1);
  });

  it('tries for three days, the last time at the very end', () => {
    let now = createdAt;
    let tries = 0;
    for (
      let next: Date | null = createdAt;
      next;
      next = nextTryAt({ tries, createdAt, now, random: 0.5 })
    ) {
      now = next;
      tries++;
    }
    expect(seconds(createdAt, now)).toBe(3 * 86_400);
    expect(tries).toBeGreaterThan(10);
    expect(tries).toBeLessThan(20);
  });
});
