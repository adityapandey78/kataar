import { describe, expect, it } from 'vitest';
import { findFirstDay, toDayRange } from '@/modules/explore/helpers/day-range';
import { NO_FILTERS } from '@/modules/explore/helpers/filters';
import type { Filters } from '@/modules/explore/types/explore';

/** Wednesday 23 December 2026, half past midnight in India, where it is still Tuesday in UTC. */
const WEDNESDAY = Date.parse('2026-12-22T19:00:00Z');
const noonOn = (day: string) => Date.parse(`${day}T12:00:00+05:30`);

describe('toDayRange', () => {
  it('counts days in India, whatever the clock says elsewhere', () => {
    expect(toDayRange('today', WEDNESDAY)).toEqual({ from: '2026-12-23', to: '2026-12-23' });
    expect(toDayRange('tomorrow', WEDNESDAY)).toEqual({ from: '2026-12-24', to: '2026-12-24' });
    expect(toDayRange('week', WEDNESDAY)).toEqual({ from: '2026-12-23', to: '2026-12-29' });
  });

  it.each([
    ['Wednesday', '2026-12-23', '2026-12-26', '2026-12-27'],
    ['Saturday', '2026-12-26', '2026-12-26', '2026-12-27'],
    ['Sunday', '2026-12-27', '2026-12-27', '2026-12-27'],
  ])('knows the weekend on a %s, and the one after it', (_, today, from, to) => {
    expect(toDayRange('weekend', noonOn(today))).toEqual({ from, to });
    expect(toDayRange('next-weekend', noonOn(today))).toEqual({
      from: '2027-01-02',
      to: '2027-01-03',
    });
  });
});

describe('findFirstDay', () => {
  it('is today, or the first day of a time that is still to come', () => {
    const firstDayOf = (when: Filters['when']) => findFirstDay({ ...NO_FILTERS, when }, WEDNESDAY);
    expect([
      firstDayOf(null),
      firstDayOf('week'),
      firstDayOf('weekend'),
      firstDayOf({ from: '2026-12-01', to: '2026-12-30' }),
    ]).toEqual(['2026-12-23', '2026-12-23', '2026-12-26', '2026-12-23']);
  });
});
