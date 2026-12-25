import { expect, it } from 'vitest';
import { leavesFrom, payoutDay } from '@/common/helpers/payout-day';

it('money for an event leaves two days after its end, on that day in India', () => {
  const leaves = leavesFrom({
    startsAt: '2030-01-12T20:00:00.000Z',
    endsAt: '2030-01-15T20:00:00.000Z',
  });
  expect(leavesFrom({ startsAt: '2030-01-15T20:00:00.000Z', endsAt: null })).toBe(leaves);
  expect(leaves).toBe('2030-01-17T20:00:00.000Z');
  expect(payoutDay(leaves)).toBe('Fri 18 Jan');
});
