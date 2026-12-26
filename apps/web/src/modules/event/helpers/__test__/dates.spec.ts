import { describe, expect, it } from 'vitest';
import type { SeriesDates } from '@/common/types/event';
import {
  pickDateOnDay,
  groupByDay,
  selectVisibleDays,
  findNextDate,
  askForDate,
} from '@/modules/event/helpers/dates';

const zone = 'Asia/Kolkata';
type One = SeriesDates['dates'][number];
const date = (id: string, local: string, more: Partial<One> = {}): One => ({
  id,
  startsAt: new Date(`${local}:00+05:30`).toISOString(),
  endsAt: null,
  status: 'on_sale',
  cancelled: false,
  salesOpenAt: null,
  left: 'many',
  ...more,
});

describe('the dates of a series', () => {
  it('are days, each with its times', () => {
    const days = groupByDay(
      [
        date('a', '2027-01-02T11:00'),
        date('b', '2027-01-02T19:30', { left: 'few' }),
        date('c', '2027-01-03T00:30', { left: 'none' }),
      ],
      zone,
    );
    expect(days.map(({ day, times, note }) => [day, times.map(({ id }) => id), note])).toEqual([
      ['2027-01-02', ['a', 'b'], null],
      ['2027-01-03', ['c'], 'Sold out'],
    ]);
  });

  it.each([
    ['nothing while there are places at one of its times', [{ left: 'none' }, {}], null],
    [
      'that few are left when that is so for all that is left',
      [{ left: 'none' }, { left: 'few' }],
      'Few left',
    ],
    ['sold out only when all of it is', [{ left: 'none' }, { left: 'none' }], 'Sold out'],
    ['closed', [{ status: 'closed' }], 'Closed'],
    ['sold out rather than closed', [{ status: 'closed' }, { left: 'none' }], 'Sold out'],
    [
      'cancelled only when all of it is',
      [{ status: 'closed', cancelled: true, left: 'none' }],
      'Cancelled',
    ],
    [
      'what is so for the times that go ahead',
      [{ status: 'closed', cancelled: true }, { left: 'few' }],
      'Few left',
    ],
    ['when sales open', [{ salesOpenAt: '2026-12-31T06:30:00.000Z' }], 'Opens 31 Dec'],
  ] as [string, Partial<One>[], string | null][])('say %s', (_case, times, says) => {
    const [day] = groupByDay(
      times.map((more, i) => date(`t${i}`, `2027-01-02T1${i}:00`, more)),
      zone,
    );
    expect(day?.note).toBe(says);
  });

  it('are asked for by their weekday when all fall on one', () => {
    const on = (...days: string[]) =>
      askForDate(
        groupByDay(
          days.map((day) => date(day, `${day}T06:00`)),
          zone,
        ),
      );
    expect(on('2027-01-02', '2027-01-09')).toBe('Choose your Saturday');
    expect(on('2027-01-02', '2027-01-03')).toBe('Choose your date');
    expect(on('2027-01-02')).toBe('Choose your date');
  });

  it('lead to the same time of day when that has places, else to the first that has', () => {
    const [day] = groupByDay(
      [
        date('morning', '2027-01-09T11:00'),
        date('noon', '2027-01-09T15:00', { left: 'none' }),
        date('evening', '2027-01-09T19:30'),
      ],
      zone,
    );
    const from = (local: string) =>
      pickDateOnDay(day!, new Date(`${local}:00+05:30`).toISOString(), zone).id;
    expect(from('2027-01-02T19:30')).toBe('evening');
    expect(from('2027-01-02T15:00')).toBe('morning');
    expect(from('2027-01-02T08:00')).toBe('morning');
    const [left] = groupByDay(
      [
        date('off', '2027-01-09T11:00', { status: 'closed', cancelled: true }),
        date('closed', '2027-01-09T19:30', { status: 'closed' }),
      ],
      zone,
    );
    expect(pickDateOnDay(left!, new Date('2027-01-02T11:00:00+05:30').toISOString(), zone).id).toBe(
      'closed',
    );
  });

  it('are twelve at first, and all of them when the chosen one is further on', () => {
    const days = groupByDay(
      Array.from({ length: 14 }, (_, i) =>
        date(`d${i}`, `2027-01-${String(i + 1).padStart(2, '0')}T19:30`),
      ),
      zone,
    );
    expect(selectVisibleDays(days, 'd3')).toHaveLength(12);
    expect(selectVisibleDays(days, 'd13')).toHaveLength(14);
    expect(selectVisibleDays(days, 'the pass')).toHaveLength(12);
    expect(selectVisibleDays(days.slice(0, 13), 'd0')).toHaveLength(12);
    expect(selectVisibleDays(days.slice(0, 12), 'd0')).toHaveLength(12);
  });

  it('begin for somebody with the link of the series at the first with places', () => {
    const gone = date('gone', '2027-01-02T19:30', { left: 'none' });
    const closed = date('closed', '2027-01-09T19:30', { status: 'closed' });
    expect(findNextDate([gone, closed, date('open', '2027-01-16T19:30')])?.id).toBe('open');
    expect(findNextDate([gone, closed])?.id).toBe('gone');
    const off = date('off', '2026-12-26T19:30', { status: 'closed', cancelled: true });
    expect(findNextDate([off, closed])?.id).toBe('closed');
    expect(findNextDate([off])?.id).toBe('off');
    expect(findNextDate([])).toBeUndefined();
  });
});
