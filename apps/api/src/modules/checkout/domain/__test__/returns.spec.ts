import { describe, expect, it } from 'vitest';
import { returnBy } from '@kataar/shared';
import { assertMayReturn } from '@/modules/checkout/domain/returns.js';
import { errorCode } from '@test/unit/domain-error.js';

const DAY = 24 * 60 * 60 * 1000;
const movedAt = new Date('2030-01-05T06:30:00.000Z');
const days = (n: number, ms = 0) => new Date(movedAt.getTime() + n * DAY + ms);

describe('giving tickets back after a move', () => {
  it('is possible for seven days, or until the event begins', () => {
    expect(returnBy(movedAt, days(30))).toEqual(days(7));
    expect(returnBy(movedAt, days(2))).toEqual(days(2));
  });

  it.each([
    ['in time', { startsAt: days(30) }, days(7, -1), 'no-error'],
    ['at the end of the seven days', { startsAt: days(30) }, days(7), 'return.too_late'],
    ['when it begins earlier', { startsAt: days(2) }, days(2), 'return.too_late'],
    ['without a move', { startsAt: days(30), movedAt: null }, days(1), 'return.not_moved'],
    [
      'of an event that is off',
      { startsAt: days(30), eventCancelledAt: days(1) },
      days(1),
      'return.event_cancelled',
    ],
    [
      'of tickets that were free',
      { startsAt: days(30), checkoutId: null, totalMinor: 0 },
      days(1),
      'no-error',
    ],
    [
      'of tickets that were paid to the organizer',
      { startsAt: days(30), checkoutId: null },
      days(1),
      'return.paid_outside',
    ],
    [
      'of those once the event is off, whose money does not come by itself',
      { startsAt: days(30), checkoutId: null, eventCancelledAt: days(1) },
      days(1),
      'return.paid_outside',
    ],
  ])('%s', (_when, event, now, code) => {
    expect(
      errorCode(() =>
        assertMayReturn(
          { movedAt, eventCancelledAt: null, checkoutId: 'c', totalMinor: 99_900, ...event },
          now,
        ),
      ),
    ).toBe(code);
  });
});
