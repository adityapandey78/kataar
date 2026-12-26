import { describe, expect, it } from 'vitest';
import {
  monthChoices,
  groupByMonth,
  findWholeMonth,
  buildMonthStrips,
} from '@/modules/explore/helpers/months';
import type { DayGroup } from '@/modules/explore/types/helpers';

const TODAY = '2026-12-24';
const event = (id: string, startsAt: string, more: object = {}) =>
  ({
    id,
    startsAt,
    endsAt: null,
    venue: { timezone: 'Asia/Kolkata' },
    ...more,
  }) as DayGroup['events'][number];
const group = (day: string | null, ...events: DayGroup['events']): DayGroup => ({
  day,
  events,
  totalCount: null,
});

describe('festivals by month', () => {
  it('stand under the month of the date they show, and what runs already under the first of the list', () => {
    const [runs, december, january] = [
      event('runs', '2026-12-20T04:00:00Z'),
      event('dec', '2026-12-28T04:00:00Z'),
      event('jan', '2027-01-02T04:00:00Z'),
    ];
    const months = groupByMonth(
      [group(null, runs), group('2026-12-28', december), group('2027-01-02', january)],
      TODAY,
    );
    expect(months.map(({ month, events }) => [month, events.map(({ id }) => id)])).toEqual([
      ['2026-12', ['runs', 'dec']],
      ['2027-01', ['jan']],
    ]);
  });

  it('draw each month they are in: the days they are on, the weekends, and the rest', () => {
    // Saturday 30 January to Tuesday 2 February
    const strips = buildMonthStrips(
      event('over', '2027-01-30T10:00:00Z', { endsAt: '2027-02-02T16:00:00Z' }),
      '2027-01',
    );
    expect(
      strips.map(({ month, days }) => [
        month,
        days.length,
        days.flatMap((day, at) => (day === 'on' ? [at + 1] : [])),
      ]),
    ).toEqual([
      ['2027-01', 31, [30, 31]],
      ['2027-02', 28, [1, 2]],
    ]);
    expect(strips[0]!.days.slice(0, 4)).toEqual(['day', 'weekend', 'weekend', 'day']);
  });

  it('draw a night that ends the next morning as one day, and of a series every date to come', () => {
    expect(
      buildMonthStrips(
        event('night', '2026-12-31T15:00:00Z', { endsAt: '2026-12-31T21:30:00Z' }),
        '2026-12',
      ),
    ).toHaveLength(1);
    const garba = event('garba', '2027-01-08T15:00:00Z', {
      dates: ['2026-12-30', '2027-01-08', '2027-01-09', '2027-02-01'],
    });
    expect(
      buildMonthStrips(garba, '2027-01').map(({ month, days }) => [
        month,
        days.filter((day) => day === 'on').length,
      ]),
    ).toEqual([
      ['2027-01', 2],
      ['2027-02', 1],
    ]);
  });

  it('draw three months at most, however long one runs', () => {
    expect(
      buildMonthStrips(
        event('half a year', '2027-01-10T04:00:00Z', { endsAt: '2027-06-20T12:00:00Z' }),
        '2027-01',
      ).map(({ month }) => month),
    ).toEqual(['2027-01', '2027-02', '2027-03']);
    // And only from the month it stands under, when it has run for a while
    expect(
      buildMonthStrips(
        event('since autumn', '2026-10-10T04:00:00Z', { endsAt: '2027-01-20T12:00:00Z' }),
        '2026-12',
      ).map(({ month }) => month),
    ).toEqual(['2026-12', '2027-01']);
  });

  it('draw the days as they are where it is held, although the list follows the days of India', () => {
    // The evening of 31 January in New York, when it is February in India
    const [strip, ...more] = buildMonthStrips(
      event('far away', '2027-01-31T23:00:00Z', { venue: { timezone: 'America/New_York' } }),
      '2027-02',
    );
    expect([strip!.month, strip!.days.lastIndexOf('on') + 1, more]).toEqual(['2027-01', 31, []]);
  });

  it('are asked for by whole months', () => {
    expect([
      findWholeMonth({ from: '2027-02-01', to: '2027-02-28' }),
      findWholeMonth({ from: '2027-02-01', to: '2027-02-27' }),
      findWholeMonth('week'),
      findWholeMonth(null),
    ]).toEqual(['2027-02', null, null, null]);
    const counts = [
      { month: '2027-01', events: 3 },
      { month: '2027-12', events: 1 },
    ];
    expect(monthChoices(counts, null, TODAY)).toEqual([
      { value: '', label: 'Any month' },
      { value: '2027-01', label: 'January', note: '3 festivals' },
      { value: '2027-12', label: 'December 2027', note: '1 festival' },
    ]);
    // What an address asked for can be put back, also when nothing is on then
    expect(monthChoices(counts, '2027-03', TODAY).map(({ value }) => value)).toEqual([
      '',
      '2027-01',
      '2027-03',
      '2027-12',
    ]);
  });
});
