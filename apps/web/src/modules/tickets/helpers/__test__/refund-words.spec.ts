import { describe, expect, it } from 'vitest';
import { whyRefunded } from '@/modules/tickets/helpers/refund-words';

describe('why money comes back', () => {
  it.each(['late_payment', 'organizer_request'] as const)(
    'is the event when that is cancelled, and nobody was too late: %s',
    (reason) => {
      expect(whyRefunded(reason, 'Rang Bhavan', true)).toMatch(
        /^Rang Bhavan cancelled this event\./,
      );
      expect(whyRefunded(reason, 'Rang Bhavan', false)).not.toContain('cancelled');
    },
  );

  it('is still a second payment when that was one', () => {
    expect(whyRefunded('duplicate_payment', 'Rang Bhavan', true)).toContain('charged twice');
  });
});
