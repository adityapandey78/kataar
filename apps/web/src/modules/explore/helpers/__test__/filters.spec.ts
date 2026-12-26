import { describe, expect, it } from 'vitest';
import {
  clearFilters,
  findCityName,
  listActiveFilters,
  listHiddenActiveFilters,
  NO_FILTERS,
} from '@/modules/explore/helpers/filters';
import type { Filters } from '@/modules/explore/types/explore';

describe('findCityName', () => {
  it.each([
    ['written our way', 'pune', 'Pune'],
    ['by another name of it', 'Bangalore', 'Bengaluru'],
    ['by a suburb', 'Thane', 'Mumbai'],
    ['too small for our list, but with events', 'mohenjo', 'Mohenjo'],
    ['nobody has heard of', 'Call 1800 000 now', null],
  ])('names a city %s', (_, city, expected) => {
    expect(findCityName(city, [{ name: 'Mohenjo' }])).toBe(expected);
  });
});

describe('listActiveFilters', () => {
  it('names what is set and takes off one at a time, but not the sort', () => {
    const filters: Filters = {
      ...NO_FILTERS,
      city: 'Goa',
      when: { from: '2027-01-10', to: '2027-01-12' },
      sort: 'price',
    };
    const activeFilters = listActiveFilters(filters);
    expect(activeFilters.map(({ label }) => label)).toEqual(['Goa', '10 Jan to 12 Jan']);
    expect(activeFilters[0]!.filtersWithout).toEqual({ ...filters, city: null });
  });
});

describe('listHiddenActiveFilters', () => {
  it('names what stands neither in the title nor in the search, the order too', () => {
    const filters: Filters = {
      ...NO_FILTERS,
      q: 'raga',
      city: 'Goa',
      when: 'today',
      price: 'free',
      sort: 'new',
    };
    expect(listHiddenActiveFilters(filters).map(({ label }) => label)).toEqual([
      'Free',
      'Newly added',
    ]);
    expect(listHiddenActiveFilters(filters)[1]!.filtersWithout).toEqual({
      ...filters,
      sort: 'soonest',
    });
    expect(listHiddenActiveFilters({ ...filters, price: null, sort: 'soonest' })).toEqual([]);
    // How hard an outing is stands on the page itself
    const finer: Filters = {
      ...NO_FILTERS,
      category: 'outdoors',
      setting: 'outdoors',
      forChildren: true,
      picked: true,
      level: 'easy',
    };
    expect(listHiddenActiveFilters(finer).map(({ label }) => label)).toEqual([
      'Outdoors',
      'For children',
      'Picked by Kataar',
    ]);
    expect(clearFilters(finer, listHiddenActiveFilters(finer))).toEqual({
      ...NO_FILTERS,
      category: 'outdoors',
      level: 'easy',
    });
    expect(listActiveFilters(finer).map(({ label }) => label)).toContain('Easy');
  });
});
