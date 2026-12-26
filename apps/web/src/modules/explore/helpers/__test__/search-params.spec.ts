import { describe, expect, it } from 'vitest';
import { NO_FILTERS } from '@/modules/explore/helpers/filters';
import { parseFilters, writeFilters } from '@/modules/explore/helpers/search-params';
import type { Filters } from '@/modules/explore/types/explore';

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

describe('writeFilters', () => {
  it('leaves defaults out', () => {
    expect(writeFilters(NO_FILTERS)).toBe('');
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
    expect(parseFilters(Object.fromEntries(new URLSearchParams(writeFilters(filters))))).toEqual(
      filters,
    );
  });
});
