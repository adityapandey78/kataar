import { describe, expect, it } from 'vitest';
import {
  groupByDay,
  buildDayTitle,
  filterByDay,
  dateTextOnDay,
} from '@/modules/explore/helpers/days';
import { NO_FILTERS } from '@/modules/explore/helpers/filters';
import type { Results } from '@/modules/explore/types/explore';
import type { DayGroup } from '@/modules/explore/types/helpers';

/** Thursday morning in India. */
const NOW = '2026-12-24T04:00:00.000Z';
type Event = Results['events'][number];
const event = (id: string, more: Partial<Event> = {}): Event => ({
  id,
  name: id,
  poster: null,
  startsAt: '2026-12-26T13:30:00.000Z',
  endsAt: null,
  status: 'on_sale',
  category: 'music',
  type: null,
  level: null,
  minAge: null,
  salesOpenAt: null,
  nextTicketsAt: null,
  venue: { name: 'Hall', city: 'Pune', timezone: 'Asia/Kolkata' },
  cheapest: { priceMinor: 0, currency: 'INR' },
  left: 'many',
  series: null,
  store: { name: 'Store', slug: 'store' },
  ...more,
});
const page = (ids: string, days: Results['days'], nextCursor: string | null = null): Results => ({
  events: [...ids].map((id) => event(id)),
  days,
  counts: null,
  nextCursor,
  now: NOW,
});
const ids = (groups: DayGroup[]) =>
  groups.map(({ day, events, totalCount }) => [
    day,
    events.map(({ id }) => id).join(''),
    totalCount,
  ]);

describe('the days of a list', () => {
  it('go on over the pages, and no event stands twice', () => {
    const first = page('abc', [
      { day: '2026-12-26', shown: 2, events: 2 },
      { day: '2026-12-27', shown: 1, events: 3 },
    ]);
    const second = page('cde', [
      { day: '2026-12-27', shown: 2, events: 3 },
      { day: '2026-12-28', shown: 1, events: 1 },
    ]);
    expect(ids(groupByDay([first, second], true))).toEqual([
      ['2026-12-26', 'ab', null],
      ['2026-12-27', 'cd', 3],
      ['2026-12-28', 'e', null],
    ]);
    // Everything of its last day stood on the page before
    expect(
      ids(groupByDay([first, page('c', [{ day: '2026-12-29', shown: 1, events: 1 }])], true)),
    ).toHaveLength(2);
    expect(groupByDay([page('abc', null)], true)).toEqual([]);
  });

  it('say how many there are when not all of them stand here, and not while the next page has the rest', () => {
    expect(
      ids(groupByDay([page('abcdef', [{ day: '2026-12-26', shown: 6, events: 8 }])], true)),
    ).toEqual([['2026-12-26', 'abcdef', 8]]);
    expect(
      ids(groupByDay([page('abcdef', [{ day: '2026-12-26', shown: 6, events: 6 }])], true)),
    ).toEqual([['2026-12-26', 'abcdef', null]]);
    const few = page('abcd', [{ day: '2026-12-26', shown: 4, events: 8 }], 'next');
    expect(ids(groupByDay([few], true))).toEqual([['2026-12-26', 'abcd', null]]);
    expect(
      ids(
        groupByDay([few, page('ef', [{ day: '2026-12-26', shown: 2, events: 8 }], 'next')], true),
      ),
    ).toEqual([['2026-12-26', 'abcdef', 8]]);
    // Something earlier went on sale between the two, so the sixth is the seventh now
    expect(
      ids(
        groupByDay(
          [
            few,
            page(
              'efg',
              [
                { day: '2026-12-26', shown: 1, events: 9 },
                { day: '2026-12-27', shown: 2, events: 2 },
              ],
              'next',
            ),
          ],
          true,
        ),
      ),
    ).toEqual([
      ['2026-12-26', 'abcde', 9],
      ['2026-12-27', 'fg', null],
    ]);
    // A list of one day has all of them, and turns its pages
    expect(
      ids(groupByDay([page('abcdefg', [{ day: '2026-12-26', shown: 7, events: 30 }])], false)),
    ).toEqual([['2026-12-26', 'abcdefg', null]]);
  });

  it.each([
    ['2026-12-24', { number: '24', name: 'Today', detail: 'Thursday, December' }],
    ['2026-12-25', { number: '25', name: 'Tomorrow', detail: 'Friday, December' }],
    ['2027-01-02', { number: '2', name: 'Saturday', detail: 'January' }],
    ['2027-12-25', { number: '25', name: 'Saturday', detail: 'December 2027' }],
  ])('are called by what people say: %s', (day, title) => {
    expect(buildDayTitle({ day, events: [], totalCount: null }, NOW)).toEqual(title);
  });

  it('have a place of its own for what runs already, today or on the day the list begins', () => {
    const began = (startsAt: string) =>
      buildDayTitle({ day: null, events: [event('a', { startsAt })], totalCount: null }, NOW).name;
    expect(began('2026-12-20T04:00:00.000Z')).toBe('On now');
    expect(began('2026-12-30T04:00:00.000Z')).toBe('Already on by then');
  });

  it('lead to a list of their own, with what was chosen before', () => {
    const comedy = { ...NO_FILTERS, category: 'comedy' as const, city: 'Pune' };
    expect(filterByDay(comedy, '2026-12-24', NOW)).toEqual({ ...comedy, when: 'today' });
    expect(filterByDay(comedy, '2026-12-25', NOW).when).toBe('tomorrow');
    expect(filterByDay(comedy, '2026-12-26', NOW).when).toEqual({
      from: '2026-12-26',
      to: '2026-12-26',
    });
  });

  it('leave only the time to say, or until when it goes on', () => {
    const fair = event('fair', { endsAt: '2026-12-29T13:30:00.000Z' });
    expect(dateTextOnDay(event('a'), '2026-12-26', NOW)).toBe('7:00 pm');
    expect(dateTextOnDay(fair, '2026-12-26', NOW)).toBe('7:00 pm, to Tue 29 Dec');
    // A party until two in the morning belongs to its evening
    expect(
      dateTextOnDay(event('b', { endsAt: '2026-12-26T20:30:00.000Z' }), '2026-12-26', NOW),
    ).toBe('7:00 pm');
    expect(dateTextOnDay({ ...fair, startsAt: '2026-12-20T13:30:00.000Z' }, null, NOW)).toBe(
      'Until Tue 29 Dec',
    );
  });
});
