import { describe, expect, it } from 'vitest';
import { buildCardDateTexts, buildDayTitle } from '@/modules/explore/helpers/days';
import { mergeWeekends } from '@/modules/explore/helpers/weekends';
import type { DayGroup } from '@/modules/explore/types/helpers';

/** Thursday morning in India. */
const NOW = '2026-12-24T04:00:00.000Z';
const event = (id: string, startsAt = '2027-01-02T00:30:00.000Z', dates = 0) =>
  ({
    id,
    startsAt,
    endsAt: null,
    venue: { name: 'Hall', city: 'Pune', timezone: 'Asia/Kolkata' },
    series: dates > 0 ? { id: 's', dates, times: 0 } : null,
  }) as DayGroup['events'][number];
const group = (day: string | null, ...ids: string[]): DayGroup => ({
  day,
  events: ids.map((id) => event(id)),
  totalCount: null,
});
const seen = (groups: DayGroup[]) =>
  groups.map(({ day, isWeekend, events }) => [
    day,
    Boolean(isWeekend),
    events.map(({ id }) => id).join(''),
  ]);

describe('outings by weekend', () => {
  it('have both days under the Saturday, also when nothing is on that day, and what is on in the week where it is', () => {
    const groups = [
      group(null, 'r'),
      group('2026-12-26', 'a'),
      group('2026-12-27', 'b', 'c'),
      group('2026-12-30', 'd'),
      group('2027-01-03', 'e'),
    ];
    expect(seen(mergeWeekends(groups))).toEqual([
      [null, false, 'r'],
      ['2026-12-26', true, 'abc'],
      ['2026-12-30', false, 'd'],
      ['2027-01-02', true, 'e'],
    ]);
  });

  it.each([
    [NOW, '2026-12-26', { number: '26', name: 'This weekend', detail: 'Sat 26 and Sun 27 Dec' }],
    // On Sunday the weekend is still this one
    [
      '2026-12-27T04:00:00.000Z',
      '2026-12-26',
      { number: '26', name: 'This weekend', detail: 'Sat 26 and Sun 27 Dec' },
    ],
    [NOW, '2027-01-02', { number: '2', name: 'Next weekend', detail: 'Sat 2 and Sun 3 Jan' }],
    [NOW, '2027-01-30', { number: '30', name: 'Weekend', detail: 'Sat 30 and Sun 31 Jan' }],
    [NOW, '2027-07-31', { number: '31', name: 'Weekend', detail: 'Sat 31 Jul and Sun 1 Aug' }],
    [NOW, '2027-12-25', { number: '25', name: 'Weekend', detail: 'Sat 25 and Sun 26 Dec 2027' }],
  ])('are called by what people say: %s, %s', (now, day, title) => {
    expect(buildDayTitle({ day, isWeekend: true, events: [], totalCount: null }, now)).toEqual(
      title,
    );
  });

  it('say on the card which of the two days, and the time where they meet', () => {
    expect(
      buildCardDateTexts(event('a', undefined, 10), { day: '2027-01-02', isWeekend: true }, NOW),
    ).toEqual({ dateText: 'Sat 2 Jan and 10 more dates', timeText: '6:00 am' });
    expect(buildCardDateTexts(event('a'), { day: '2027-01-02' }, NOW)).toEqual({
      dateText: '6:00 am',
    });
  });
});
