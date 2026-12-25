import { describe, expect, it } from 'vitest';
import { alongWith as alongIn, assertDatesFit, assertFitInOneGo, MOST_SEATS_AT_ONCE } from '@/modules/catalog/domain/series.js';
import type { EventTimes } from '@/modules/catalog/domain/event-rules.js';
import { errorCode } from '@test/unit/domain-error.js';

const alongWith = (other: EventTimes, before: EventTimes, after: EventTimes) => alongIn(other, before, after, 'Asia/Kolkata');
const at = (text: string) => new Date(`${text}:00+05:30`);
const times = (day: string, start: string, more: { end?: string; doors?: string; salesEnd?: string } = {}) => ({
  startsAt: at(`${day}T${start}`),
  endsAt: more.end ? at(`${day}T${more.end}`) : null,
  doorsAt: more.doors ? at(`${day}T${more.doors}`) : null,
  salesOpenAt: null,
  salesEndAt: more.salesEnd ? at(`${day}T${more.salesEnd}`) : null,
});

describe('the dates of a series', () => {
  const saturdays = (n: number) => Array.from({ length: n }, (_, week) => new Date(Date.UTC(2027, 0, 2 + week * 7)));

  it('are 60 coming ones at most, and no two at the same time', () => {
    expect(() => assertDatesFit(saturdays(60))).not.toThrow();
    expect(errorCode(() => assertDatesFit(saturdays(61)))).toBe('series.too_many_dates');
    expect(errorCode(() => assertDatesFit([...saturdays(2), saturdays(1)[0]!]))).toBe('series.same_start');
  });

  it('go on sale together as long as they are not too many places, and one alone always', () => {
    expect(() => assertFitInOneGo(MOST_SEATS_AT_ONCE, 12)).not.toThrow();
    expect(errorCode(() => assertFitInOneGo(MOST_SEATS_AT_ONCE + 1, 12))).toBe('series.too_many_seats');
    expect(() => assertFitInOneGo(MOST_SEATS_AT_ONCE + 1, 1)).not.toThrow();
  });
});

describe('a change for all dates', () => {
  const before = times('2027-01-02', '06:00', { end: '11:00' });

  it('moves those at the same time of day along, each on its own day', () => {
    const after = times('2027-01-02', '07:00', { end: '13:00', doors: '06:30', salesEnd: '13:00' });
    expect(alongWith(times('2027-01-09', '06:00', { end: '10:00' }), before, after)).toEqual(times('2027-01-09', '07:00', { end: '13:00', doors: '06:30', salesEnd: '13:00' }));
  });

  it('leaves another time of that day alone, but for the opening, which is one for all', () => {
    const afternoon = times('2027-01-09', '16:00', { end: '18:00' });
    const salesOpenAt = at('2026-12-28T12:00');
    expect(alongWith(afternoon, before, { ...times('2027-01-02', '07:00', { end: '13:00' }), salesOpenAt })).toEqual({ ...afternoon, salesOpenAt });
  });

  it('takes no other day along: from Saturday to Sunday moves one date', () => {
    const other = times('2027-01-09', '06:00', { end: '10:00' });
    expect(alongWith(other, before, times('2027-01-03', '06:00', { end: '11:00' })).startsAt).toEqual(other.startsAt);
  });

  it('goes over midnight, and from evening to early morning, as the date itself does', () => {
    const late = times('2027-01-02', '23:00');
    expect(alongWith(times('2027-01-09', '23:00'), late, times('2027-01-03', '01:00')).startsAt).toEqual(at('2027-01-10T01:00'));
    expect(alongWith(times('2027-01-09', '23:00'), late, times('2027-01-02', '05:00')).startsAt).toEqual(at('2027-01-09T05:00'));
  });

  it('takes only the time along when the date itself goes to another day', () => {
    const evening = times('2027-01-02', '19:30');
    expect(alongWith(times('2027-01-09', '19:30'), evening, times('2027-01-16', '06:00')).startsAt).toEqual(at('2027-01-09T06:00'));
  });
});
