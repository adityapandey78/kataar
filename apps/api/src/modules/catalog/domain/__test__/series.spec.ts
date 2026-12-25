import { describe, expect, it } from 'vitest';
import {
  shiftWithSeries as alongIn,
  assertDatesFit,
  assertNotTooManySeats,
  assertPassFits,
  assertPassIsCancelledFirst,
  assertPassKeepsADate,
  findLastToEnd,
  MAX_SEATS_AT_ONCE,
} from '@/modules/catalog/domain/series.js';
import type { EventTimes } from '@/modules/catalog/types/domain.js';
import { errorCode } from '@test/unit/domain-error.js';

const alongWith = (other: EventTimes, before: EventTimes, after: EventTimes) =>
  alongIn(other, before, after, 'Asia/Kolkata');
const at = (text: string) => new Date(`${text}:00+05:30`);
const times = (
  day: string,
  start: string,
  more: { end?: string; doors?: string; salesEnd?: string } = {},
) => ({
  startsAt: at(`${day}T${start}`),
  endsAt: more.end ? at(`${day}T${more.end}`) : null,
  doorsAt: more.doors ? at(`${day}T${more.doors}`) : null,
  salesOpenAt: null,
  salesEndAt: more.salesEnd ? at(`${day}T${more.salesEnd}`) : null,
});

describe('the dates of a series', () => {
  const saturdays = (n: number) =>
    Array.from({ length: n }, (_, week) => new Date(Date.UTC(2027, 0, 2 + week * 7)));

  it('are 60 coming ones at most, and no two at the same time', () => {
    expect(() => assertDatesFit(saturdays(60))).not.toThrow();
    expect(errorCode(() => assertDatesFit(saturdays(61)))).toBe('series.too_many_dates');
    expect(errorCode(() => assertDatesFit([...saturdays(2), saturdays(1)[0]!]))).toBe(
      'series.same_start',
    );
  });

  it('are not all deleted while there is a pass for them', () => {
    const [date, pass] = [{ isPass: false }, { isPass: true }];
    for (const others of [[pass], [pass, pass]]) {
      expect(errorCode(() => assertPassKeepsADate(date, others))).toBe('series.pass_needs_a_date');
    }
    for (const others of [[], [date], [pass, date]]) {
      expect(() => assertPassKeepsADate(date, others)).not.toThrow();
    }
    expect(() => assertPassKeepsADate(pass, [])).not.toThrow();
  });

  it('go on sale together as long as they are not too many places, and one alone always', () => {
    expect(() => assertNotTooManySeats(MAX_SEATS_AT_ONCE, 12)).not.toThrow();
    expect(errorCode(() => assertNotTooManySeats(MAX_SEATS_AT_ONCE + 1, 12))).toBe(
      'series.too_many_seats',
    );
    expect(() => assertNotTooManySeats(MAX_SEATS_AT_ONCE + 1, 1)).not.toThrow();
  });
});

describe('a pass and the dates', () => {
  const ground = { name: 'Ground', capacity: 5_000 };

  it('share the places of a section', () => {
    expect(() =>
      assertPassFits([{ ...ground, placesForPasses: 300, placesForDate: 4_700 }]),
    ).not.toThrow();
    expect(
      errorCode(() => assertPassFits([{ ...ground, placesForPasses: 301, placesForDate: 4_700 }])),
    ).toBe('series.pass_too_big');
  });

  it('cannot both sell the same seats', () => {
    expect(() =>
      assertPassFits([{ name: 'Stalls', capacity: 10, placesForPasses: 10, placesForDate: 10 }]),
    ).toThrow('Stalls has 10 places, and the dates sell all of them');
  });
});

describe('cancelling a date', () => {
  const date = { id: 'date', isPass: false };
  const pass = { id: 'pass', isPass: true };

  it('is fine as long as the pass has another one, or there is no pass', () => {
    expect(() => assertPassIsCancelledFirst([])).not.toThrow();
    expect(() => assertPassIsCancelledFirst([date])).not.toThrow();
    expect(() => assertPassIsCancelledFirst([pass, date])).not.toThrow();
  });

  it('is refused for the last one while its pass still stands, and names that pass', () => {
    expect(errorCode(() => assertPassIsCancelledFirst([pass]))).toBe('series.cancel_pass_first');
    expect(() => assertPassIsCancelledFirst([pass])).toThrow(
      expect.objectContaining({ details: { passId: 'pass' } }),
    );
  });

  it('finds the one that ends last, whether they say when they end or not', () => {
    const forAll = times('2027-01-02', '19:00');
    const [first, second] = [
      times('2027-01-02', '19:00', { end: '22:00' }),
      times('2027-01-09', '19:00'),
    ];
    expect(findLastToEnd([forAll, first, second])).toBe(second);
    expect(findLastToEnd([forAll, first])).toBe(first);
    expect(findLastToEnd([forAll])).toBe(forAll);
  });
});

describe('a change for all dates', () => {
  const before = times('2027-01-02', '06:00', { end: '11:00' });

  it('moves those at the same time of day along, each on its own day', () => {
    const after = times('2027-01-02', '07:00', { end: '13:00', doors: '06:30', salesEnd: '13:00' });
    expect(alongWith(times('2027-01-09', '06:00', { end: '10:00' }), before, after)).toEqual(
      times('2027-01-09', '07:00', { end: '13:00', doors: '06:30', salesEnd: '13:00' }),
    );
  });

  it('leaves another time of that day alone, but for the opening, which is one for all', () => {
    const afternoon = times('2027-01-09', '16:00', { end: '18:00' });
    const salesOpenAt = at('2026-12-28T12:00');
    // Only times: whatever else the other date has must not be written over what has just changed
    const event = { ...afternoon, name: 'The old name' };
    expect(
      alongWith(event, before, { ...times('2027-01-02', '07:00', { end: '13:00' }), salesOpenAt }),
    ).toEqual({ ...afternoon, salesOpenAt });
  });

  it('takes no other day along: from Saturday to Sunday moves one date', () => {
    const other = times('2027-01-09', '06:00', { end: '10:00' });
    expect(
      alongWith(other, before, times('2027-01-03', '06:00', { end: '11:00' })).startsAt,
    ).toEqual(other.startsAt);
  });

  it('goes over midnight, and from evening to early morning, as the date itself does', () => {
    const late = times('2027-01-02', '23:00');
    expect(
      alongWith(times('2027-01-09', '23:00'), late, times('2027-01-03', '01:00')).startsAt,
    ).toEqual(at('2027-01-10T01:00'));
    expect(
      alongWith(times('2027-01-09', '23:00'), late, times('2027-01-02', '05:00')).startsAt,
    ).toEqual(at('2027-01-09T05:00'));
  });

  it('takes only the time along when the date itself goes to another day', () => {
    const evening = times('2027-01-02', '19:30');
    expect(
      alongWith(times('2027-01-09', '19:30'), evening, times('2027-01-16', '06:00')).startsAt,
    ).toEqual(at('2027-01-09T06:00'));
    // Less than 24 hours on, and still another day
    expect(
      alongWith(times('2027-01-09', '19:30'), evening, times('2027-01-03', '10:00')).startsAt,
    ).toEqual(at('2027-01-09T10:00'));
    expect(
      alongWith(
        times('2027-01-09', '10:00'),
        times('2027-01-02', '10:00'),
        times('2027-01-01', '19:30'),
      ).startsAt,
    ).toEqual(at('2027-01-09T19:30'));
  });
});
