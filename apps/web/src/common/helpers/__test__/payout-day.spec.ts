import { expect, it } from 'vitest';
import { payoutAvailableFrom, formatPayoutDay } from '@/common/helpers/payout-day';

it('money for an event leaves two days after its end, on that day in India', () => {
  const leaves = payoutAvailableFrom({
    startsAt: '2030-01-12T20:00:00.000Z',
    endsAt: '2030-01-15T20:00:00.000Z',
  });
  expect(payoutAvailableFrom({ startsAt: '2030-01-15T20:00:00.000Z', endsAt: null })).toBe(leaves);
  expect(leaves).toBe('2030-01-17T20:00:00.000Z');
  expect(formatPayoutDay(leaves)).toBe('Fri 18 Jan');
});
