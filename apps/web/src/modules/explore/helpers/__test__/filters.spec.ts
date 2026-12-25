import { describe, expect, it } from 'vitest';
import {
  cleared,
  daysOf,
  discoverQuery,
  extras,
  firstDay,
  knownCity,
  NO_FILTERS,
  parseFilters,
  setFilters,
  writeFilters,
} from '@/modules/explore/helpers/filters';
import type { Filters } from '@/modules/explore/types/explore';

/** Wednesday 23 December 2026, half past midnight in India, where it is still Tuesday in UTC. */
const WEDNESDAY = Date.parse('2026-12-22T19:00:00Z');
const noonOn = (day: string) => Date.parse(`${day}T12:00:00+05:30`);
const asked = (filters: Partial<Filters>) =>
  Object.fromEntries(new URLSearchParams(discoverQuery({ ...NO_FILTERS, ...filters }, WEDNESDAY)));

describe('parseFilters', () => {
  it('finds nothing in an empty address', () => {
    expect(parseFilters({})).toEqual(NO_FILTERS);
  });

  it.each<[string, Parameters<typeof parseFilters>[0]]>([
    [
      'a word that is no choice',
      {
        category: 'opera',
        type: 'polka',
        when: 'someday',
        price: '7',
        language: 'xx',
        sort: 'random',
      },
    ],
    ['a repeated value', { q: ['a', 'b'], city: ['Pune', 'Goa'] }],
    ['a day that does not exist', { from: '2027-02-31', to: '2027-03-02' }],
    ['days in the wrong order', { from: '2027-01-12', to: '2027-01-10' }],
    ['the last day there is', { from: '9999-12-31', to: '9999-12-31' }],
    ['the year 0', { from: '0000-01-01', to: '0000-01-02' }],
    ['half a range', { from: '2027-01-12' }],
    ['only spaces', { q: '   ', city: ' ' }],
  ])('ignores %s', (_, address) => {
    expect(parseFilters(address)).toEqual(NO_FILTERS);
  });

  it('cuts a search the API would refuse', () => {
    expect(parseFilters({ q: 'x'.repeat(200) }).q).toHaveLength(80);
  });
});

describe('knownCity', () => {
  it.each([
    ['written our way', 'pune', 'Pune'],
    ['by another name of it', 'Bangalore', 'Bengaluru'],
    ['by a suburb', 'Thane', 'Mumbai'],
    ['too small for our list, but with events', 'mohenjo', 'Mohenjo'],
    ['nobody has heard of', 'Call 1800 000 now', null],
  ])('names a city %s', (_, city, expected) => {
    expect(knownCity(city, [{ name: 'Mohenjo' }])).toBe(expected);
  });
});

describe('writeFilters', () => {
  it('leaves defaults out', () => {
    expect(writeFilters(NO_FILTERS).toString()).toBe('');
  });

  it.each<Filters>([
    {
      q: 'rock & roll',
      category: 'music',
      type: null,
      city: 'Jaipur',
      when: 'weekend',
      price: '500',
      language: 'mr',
      setting: 'outdoors',
      forChildren: true,
      level: 'easy',
      picked: true,
      sort: 'price',
    },
    { ...NO_FILTERS, type: 'stand-up' },
    { ...NO_FILTERS, when: { from: '2027-01-10', to: '2027-01-12' } },
  ])('is read back as it was written: $when', (filters) => {
    expect(parseFilters(Object.fromEntries(writeFilters(filters)))).toEqual(filters);
  });
});

describe('daysOf', () => {
  it('counts days in India, whatever the clock says elsewhere', () => {
    expect(daysOf('today', WEDNESDAY)).toEqual({ from: '2026-12-23', to: '2026-12-23' });
    expect(daysOf('tomorrow', WEDNESDAY)).toEqual({ from: '2026-12-24', to: '2026-12-24' });
    expect(daysOf('week', WEDNESDAY)).toEqual({ from: '2026-12-23', to: '2026-12-29' });
  });

  it.each([
    ['Wednesday', '2026-12-23', '2026-12-26', '2026-12-27'],
    ['Saturday', '2026-12-26', '2026-12-26', '2026-12-27'],
    ['Sunday', '2026-12-27', '2026-12-27', '2026-12-27'],
  ])('knows the weekend on a %s, and the one after it', (_, today, from, to) => {
    expect(daysOf('weekend', noonOn(today))).toEqual({ from, to });
    expect(daysOf('next-weekend', noonOn(today))).toEqual({ from: '2027-01-02', to: '2027-01-03' });
  });
});

describe('firstDay', () => {
  it('is today, or the first day of a time that is still to come', () => {
    const first = (when: Filters['when']) => firstDay({ ...NO_FILTERS, when }, WEDNESDAY);
    expect([
      first(null),
      first('week'),
      first('weekend'),
      first({ from: '2026-12-01', to: '2026-12-30' }),
    ]).toEqual(['2026-12-23', '2026-12-23', '2026-12-26', '2026-12-23']);
  });
});

describe('discoverQuery', () => {
  it('asks for the soonest events when nothing is set', () => {
    expect(asked({})).toEqual({ limit: '24', sort: 'soonest', perDay: '6' });
  });

  it('asks for a few events of each day, and for all of them when it is about one day or not by date', () => {
    const { language, perDay } = asked({ language: 'mr', when: 'week' });
    expect([language, perDay]).toEqual(['mr', '6']);
    for (const filters of [
      { when: 'today' },
      { when: { from: '2027-01-10', to: '2027-01-10' } },
      { sort: 'price' },
    ] as const) {
      expect(asked(filters)).not.toHaveProperty('perDay');
    }
  });

  it('ends a range at the start of the day after, in India', () => {
    expect(asked({ when: { from: '2027-01-10', to: '2027-01-12' } })).toMatchObject({
      from: '2027-01-09T18:30:00.000Z',
      to: '2027-01-12T18:30:00.000Z',
    });
  });

  it('asks for the kind and the city', () => {
    expect(asked({ type: 'treks', city: 'Pune' })).toMatchObject({ type: 'treks', city: 'Pune' });
    expect(asked({ category: 'comedy' })).toMatchObject({ category: 'comedy' });
  });

  it('asks for what is about the person: a place, children, how hard', () => {
    expect(
      asked({ setting: 'indoors', forChildren: true, level: 'fitness', picked: true }),
    ).toMatchObject({ setting: 'indoors', forChildren: 'true', level: 'fitness', picked: 'true' });
  });

  it('asks for all outings and all festivals, which stand by weekend and by month', () => {
    for (const filters of [
      { category: 'outdoors' },
      { type: 'camping' },
      { category: 'festival' },
    ] as const) {
      expect(asked(filters)).not.toHaveProperty('perDay');
    }
    expect(asked({ type: 'garba' })).toHaveProperty('perDay');
  });

  it('sends prices in paise, and free as 0', () => {
    expect(asked({ price: '2500' })).toMatchObject({ maxPriceMinor: '250000' });
    expect(asked({ price: 'free' })).toMatchObject({ maxPriceMinor: '0' });
  });
});

describe('setFilters', () => {
  it('names what is set and takes off one at a time, but not the sort', () => {
    const filters: Filters = {
      ...NO_FILTERS,
      city: 'Goa',
      when: { from: '2027-01-10', to: '2027-01-12' },
      sort: 'price',
    };
    const set = setFilters(filters);
    expect(set.map(({ name }) => name)).toEqual(['Goa', '10 Jan to 12 Jan']);
    expect(set[0]!.without).toEqual({ ...filters, city: null });
  });
});

describe('extras', () => {
  it('names what stands neither in the title nor in the search, the order too', () => {
    const filters: Filters = {
      ...NO_FILTERS,
      q: 'raga',
      city: 'Goa',
      when: 'today',
      price: 'free',
      sort: 'new',
    };
    expect(extras(filters).map(({ name }) => name)).toEqual(['Free', 'Newly added']);
    expect(extras(filters)[1]!.without).toEqual({ ...filters, sort: 'soonest' });
    expect(extras({ ...filters, price: null, sort: 'soonest' })).toEqual([]);
    // How hard an outing is stands on the page itself
    const finer: Filters = {
      ...NO_FILTERS,
      category: 'outdoors',
      setting: 'outdoors',
      forChildren: true,
      picked: true,
      level: 'easy',
    };
    expect(extras(finer).map(({ name }) => name)).toEqual([
      'Outdoors',
      'For children',
      'Picked by Kataar',
    ]);
    expect(cleared(finer, extras(finer))).toEqual({
      ...NO_FILTERS,
      category: 'outdoors',
      level: 'easy',
    });
    expect(setFilters(finer).map(({ name }) => name)).toContain('Easy');
  });
});
