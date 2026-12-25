import { describe, expect, it } from 'vitest';
import {
  assertTimesFit,
  assertGuessIsShort,
  assertStillToCome,
  assertSalesNotOpened,
  assertOpensInFuture,
} from '@/modules/catalog/domain/event-times.js';
import type { EventTimes } from '@/modules/catalog/types/domain.js';
import { errorCode } from '@test/unit/domain-error.js';

describe('assertTimesFit', () => {
  const at = (time: string) => new Date(`2027-03-${time}:00Z`);
  const evening = {
    startsAt: at('01T19:00'),
    endsAt: at('01T22:00'),
    doorsAt: at('01T18:00'),
    salesOpenAt: at('01T09:00'),
    salesEndAt: at('01T17:00'),
  };
  const none = { endsAt: null, doorsAt: null, salesOpenAt: null, salesEndAt: null };
  const wrong = (change: Partial<EventTimes>) =>
    errorCode(() => assertTimesFit({ ...evening, ...change }));

  it('accepts an event that only says when it starts', () => {
    expect(() => assertTimesFit({ startsAt: at('01T19:00'), ...none })).not.toThrow();
  });

  it('accepts times in their order, and those that touch', () => {
    expect(() => assertTimesFit(evening)).not.toThrow();
    expect(() =>
      assertTimesFit({ ...evening, doorsAt: evening.startsAt, salesEndAt: evening.endsAt }),
    ).not.toThrow();
    expect(() =>
      assertTimesFit({ ...evening, endsAt: at('28T22:00'), salesEndAt: at('28T20:00') }),
    ).not.toThrow();
    expect(() =>
      assertTimesFit({ ...evening, endsAt: new Date('2028-03-01T19:00:00Z') }),
    ).not.toThrow();
  });

  it.each<[string, Partial<EventTimes>, string]>([
    ['ends as it starts', { endsAt: evening.startsAt }, 'event.ends_before_start'],
    ['ends before it starts', { endsAt: at('01T18:59') }, 'event.ends_before_start'],
    ['lasts longer than a year', { endsAt: new Date('2028-03-01T19:00:01Z') }, 'event.too_long'],
    ['opens its doors after the start', { doorsAt: at('01T19:01') }, 'event.invalid_doors'],
    [
      'opens its doors days before',
      {
        doorsAt: at('01T18:59'),
        startsAt: at('02T19:00'),
        endsAt: null,
        salesEndAt: null,
        salesOpenAt: null,
      },
      'event.invalid_doors',
    ],
    [
      'opens sales as it starts',
      { salesOpenAt: evening.startsAt, salesEndAt: null },
      'event.sales_open_after_start',
    ],
    ['sells after its end', { salesEndAt: at('01T22:01') }, 'event.sales_end_after_event'],
    [
      'sells after its start, without an end',
      { endsAt: null, salesEndAt: at('01T19:01') },
      'event.sales_end_after_event',
    ],
    [
      'ends sales as they open',
      { salesEndAt: evening.salesOpenAt },
      'event.sales_end_before_opening',
    ],
  ])('refuses an event that %s', (_case, change, code) => {
    expect(wrong(change)).toBe(code);
  });
});

describe('assertSalesNotOpened', () => {
  const now = new Date('2027-03-01T12:00:00Z');

  it('lets an opening be moved while it is still to come', () => {
    expect(() => assertSalesNotOpened(new Date('2027-03-01T12:00:01Z'), now)).not.toThrow();
  });

  it.each([null, now, new Date('2027-02-28T12:00:00Z')])(
    'refuses once sales have opened (at %s)',
    (salesOpenAt) => {
      expect(errorCode(() => assertSalesNotOpened(salesOpenAt, now))).toBe('event.sales_opened');
    },
  );
});

describe('assertOpensInFuture', () => {
  const now = new Date('2027-03-01T12:00:00Z');

  it('accepts a time still to come, and no other', () => {
    expect(() => assertOpensInFuture(new Date('2027-03-01T12:00:01Z'), now)).not.toThrow();
    expect(errorCode(() => assertOpensInFuture(now, now))).toBe('event.sales_open_in_past');
  });
});

describe('assertStillToCome', () => {
  const now = new Date('2027-03-01T12:00:00Z');
  const later = new Date('2027-03-01T12:00:01Z');

  it('accepts an event that starts and sells later', () => {
    expect(() => assertStillToCome({ startsAt: later, salesEndAt: null }, now)).not.toThrow();
    expect(() => assertStillToCome({ startsAt: later, salesEndAt: later }, now)).not.toThrow();
  });

  it.each(['2027-03-01T12:00:00Z', '2027-02-28T09:00:00Z'])(
    'rejects an event starting at %s',
    (startsAt) => {
      expect(
        errorCode(() => assertStillToCome({ startsAt: new Date(startsAt), salesEndAt: null }, now)),
      ).toBe('event.starts_in_past');
    },
  );

  it('rejects one that nobody could buy any more', () => {
    expect(errorCode(() => assertStillToCome({ startsAt: later, salesEndAt: now }, now))).toBe(
      'event.sales_end_in_past',
    );
  });
});

describe('an end that software has guessed', () => {
  const startsAt = new Date('2027-01-08T12:30:00Z');
  const guessed = (hours: number | null) => () =>
    assertGuessIsShort({
      startsAt,
      endsAt: hours === null ? null : new Date(startsAt.getTime() + hours * 3_600_000),
    });

  it('is a few hours after the start: the guess can still move, and the payout waits for the end', () => {
    expect(guessed(6)).not.toThrow();
    expect(errorCode(guessed(52))).toBe('event.guess_too_long');
    expect(errorCode(guessed(6.01))).toBe('event.guess_too_long');
  });

  it('is nothing without an end', () => {
    expect(guessed(null)).not.toThrow();
  });
});
