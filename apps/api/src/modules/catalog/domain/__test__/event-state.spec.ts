import { describe, expect, it } from 'vitest';
import { PAYOUT_DELAY_DAYS, SHOW_OVER_AFTER_HOURS } from '@kataar/shared';
import {
  nextStatusOnPublish,
  assertPublished,
  assertNotCancelled,
  assertNotOver,
} from '@/modules/catalog/domain/event-state.js';
import { errorCode } from '@test/unit/domain-error.js';

describe('cancelling an event', () => {
  const startsAt = new Date('2030-01-15T14:30:00.000Z');
  const hoursAfter = (from: Date, hours: number) => new Date(from.getTime() + hours * 3_600_000);
  const endsAt = hoursAfter(startsAt, 48);

  it('is possible until it is over, half a day after its end', () => {
    expect(() =>
      assertNotOver(
        { startsAt, endsAt },
        new Date(hoursAfter(endsAt, SHOW_OVER_AFTER_HOURS).getTime() - 1),
      ),
    ).not.toThrow();
    expect(
      errorCode(() =>
        assertNotOver({ startsAt, endsAt }, hoursAfter(endsAt, SHOW_OVER_AFTER_HOURS)),
      ),
    ).toBe('event.over');
    expect(
      errorCode(() =>
        assertNotOver({ startsAt, endsAt: null }, hoursAfter(startsAt, SHOW_OVER_AFTER_HOURS)),
      ),
    ).toBe('event.over');
  });

  it('ends before its money may be paid out, so that no refund has to come from another event', () => {
    expect(SHOW_OVER_AFTER_HOURS).toBeLessThan(PAYOUT_DELAY_DAYS * 24);
  });

  it('is for good', () => {
    expect(() => assertNotCancelled(null)).not.toThrow();
    expect(errorCode(() => assertNotCancelled(startsAt))).toBe('event.cancelled');
  });
});

describe('nextStatusOnPublish', () => {
  it('puts a draft event on sale', () => {
    expect(nextStatusOnPublish('draft')).toBe('on_sale');
  });

  it.each(['on_sale', 'closed'] as const)('refuses to publish an event that is %s', (status) => {
    expect(errorCode(() => nextStatusOnPublish(status))).toBe('event.not_draft');
  });
});

describe('assertPublished', () => {
  it.each(['on_sale', 'closed'] as const)(
    'lets sales be closed or reopened while the event is %s',
    (status) => {
      expect(() => assertPublished(status)).not.toThrow();
    },
  );

  it('refuses a draft, which has no sales', () => {
    expect(errorCode(() => assertPublished('draft'))).toBe('event.not_published');
  });
});
