import { describe, expect, it } from 'vitest';
import { isRecentRefund, refundReasonText } from '@/modules/tickets/helpers/refund-text';

describe('why money comes back', () => {
  it.each(['late_payment', 'organizer_request'] as const)(
    'is the event when that is cancelled, and nobody was too late: %s',
    (reason) => {
      expect(refundReasonText(reason, 'Rang Bhavan', true)).toMatch(
        /^Rang Bhavan cancelled this event\./,
      );
      expect(refundReasonText(reason, 'Rang Bhavan', false)).not.toContain('cancelled');
    },
  );

  it('is still a second payment when that was one', () => {
    expect(refundReasonText('duplicate_payment', 'Rang Bhavan', true)).toContain('charged twice');
  });
});

it('forgets a refund a month after it arrived, and never one that did not', () => {
  const updatedAt = '2026-11-01T00:00:00.000Z';
  expect(
    isRecentRefund({ status: 'succeeded', updatedAt }, Date.parse('2027-01-10T12:00:00.000Z')),
  ).toBe(false);
  expect(
    isRecentRefund({ status: 'failed', updatedAt }, Date.parse('2027-01-10T12:00:00.000Z')),
  ).toBe(true);
});
