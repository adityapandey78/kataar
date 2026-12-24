import { describe, expect, it } from 'vitest';
import { MIN_PAYOUT_MINOR } from '@kataar/shared';
import { canReceive, isDue, payableAt, payoutFor } from '@/modules/payouts/domain/payout-rules.js';

const now = new Date('2027-01-10T06:00:00Z');
const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3_600_000);

describe('when an event is paid out', () => {
  const startsAt = hoursAgo(72);

  it('is due exactly two days after it ends', () => {
    expect(payableAt({ startsAt, endsAt: hoursAgo(48) })).toEqual(now);
    expect(isDue({ startsAt, endsAt: hoursAgo(48) }, now)).toBe(true);
  });

  it('is not due while it runs, or a moment before', () => {
    expect(isDue({ startsAt, endsAt: hoursAgo(-24) }, now)).toBe(false);
    expect(isDue({ startsAt, endsAt: hoursAgo(47.99) }, now)).toBe(false);
  });

  it('counts from the start when no end is known', () => {
    expect(payableAt({ startsAt: hoursAgo(48), endsAt: null })).toEqual(now);
  });
});

describe('canReceive', () => {
  it.each([
    ['active', 24, true],
    ['active', 23.9, false],
    ['checking', 100, false],
    ['needs_attention', 100, false],
  ] as const)('%s, details given %d hours ago: %s', (status, hours, expected) => {
    expect(canReceive({ status, changedAt: hoursAgo(hours) }, now)).toBe(expected);
  });
});

describe('payoutFor', () => {
  it('adds the events up and leaves out those with nothing to pay', () => {
    expect(payoutFor([{ eventId: 'a', amountMinor: 50_000 }, { eventId: 'b', amountMinor: 0 }, { eventId: 'c', amountMinor: 25_000 }])).toEqual({
      amountMinor: 75_000,
      lines: [{ eventId: 'a', amountMinor: 50_000 }, { eventId: 'c', amountMinor: 25_000 }],
    });
  });

  it('takes back what was refunded after an earlier payout', () => {
    expect(payoutFor([{ eventId: 'a', amountMinor: 50_000 }, { eventId: 'b', amountMinor: -20_000 }])?.amountMinor).toBe(30_000);
  });

  it.each([[[]], [[{ eventId: 'a', amountMinor: MIN_PAYOUT_MINOR - 1 }]], [[{ eventId: 'a', amountMinor: -500_000 }]]])('pays nothing for %j', (shares) => {
    expect(payoutFor(shares)).toBeNull();
  });

  it('pays the smallest amount allowed', () => {
    expect(payoutFor([{ eventId: 'a', amountMinor: MIN_PAYOUT_MINOR }])?.amountMinor).toBe(MIN_PAYOUT_MINOR);
  });
});
