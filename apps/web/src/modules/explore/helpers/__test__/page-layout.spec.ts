import { describe, expect, it } from 'vitest';
import { NO_FILTERS } from '@/modules/explore/helpers/filters';
import {
  needsFilterMenu,
  isCityWithFewEvents,
  isStrolling,
  chooseLayout,
  hasTopShelves,
} from '@/modules/explore/helpers/page-layout';
import type { Counts, Filters, ShelvesAnswer } from '@/modules/explore/types/explore';

const counts = (more: Partial<Counts> = {}): Counts => ({
  total: 50,
  cities: [],
  categories: [],
  types: [],
  languages: [],
  settings: [],
  forChildren: 0,
  months: [],
  prices: { lowestMinor: 0, highestMinor: 300_000 },
  ...more,
});
const filters = (more: Partial<Filters>): Filters => ({ ...NO_FILTERS, ...more });

const NO_SHELVES: ShelvesAnswer = {
  weekend: null,
  picked: [],
  affordable: [],
  forChildren: [],
  nextWeekend: [],
  fresh: [],
  festivals: [],
  outdoors: [],
  inLanguage: null,
  elsewhere: [],
  now: '2027-01-02T10:00:00.000Z',
};

describe('a page of Explore', () => {
  it('has shelves on top as soon as one of them has events, and other cities are not one', () => {
    const events = [{}] as unknown as ShelvesAnswer['picked'];
    expect(hasTopShelves(NO_SHELVES)).toBe(false);
    expect(hasTopShelves({ ...NO_SHELVES, elsewhere: events })).toBe(false);
    expect(hasTopShelves({ ...NO_SHELVES, weekend: { days: [], events: 4 } })).toBe(true);
    expect(hasTopShelves({ ...NO_SHELVES, inLanguage: { language: 'mr', events } })).toBe(true);
    for (const shelf of ['picked', 'affordable', 'festivals', 'outdoors'] as const) {
      expect(hasTopShelves({ ...NO_SHELVES, [shelf]: events })).toBe(true);
    }
  });

  it('is for strolling while nothing but a city is chosen', () => {
    expect(isStrolling(filters({ city: 'Pune' }))).toBe(true);
    for (const more of [
      { q: 'raga' },
      { when: 'weekend' },
      { sort: 'new' },
      { price: 'free' },
      { language: 'hi' },
    ] as const) {
      expect(isStrolling(filters(more))).toBe(false);
    }
  });

  it('has no search in a city with up to seven events, and filters from twelve', () => {
    expect(
      [1, 7, 8].map((total) => isCityWithFewEvents(filters({ city: 'Pune' }), counts({ total }))),
    ).toEqual([true, true, false]);
    for (const more of [{}, { city: 'Pune', category: 'comedy' }] as const) {
      expect(isCityWithFewEvents(filters(more), counts({ total: 2 }))).toBe(false);
    }
    expect([11, 12].map((total) => needsFilterMenu(NO_FILTERS, counts({ total })))).toEqual([
      false,
      true,
    ]);
    expect(needsFilterMenu(filters({ price: 'free' }), counts({ total: 1 }))).toBe(true);
  });

  it('lays outings out by weekend and festivals by month, once there are enough', () => {
    const months = [{ month: '2027-01', events: 6 }];
    expect(chooseLayout(filters({ category: 'outdoors', city: 'Pune' }), counts())).toBe(
      'weekends',
    );
    expect(chooseLayout(filters({ type: 'treks' }), counts())).toBe('weekends');
    expect(chooseLayout(filters({ category: 'outdoors', sort: 'price' }), counts())).toBe('rows');
    expect(chooseLayout(filters({ category: 'festival' }), counts({ months }))).toBe('months');
    expect(chooseLayout(filters({ category: 'festival' }), null)).toBe('months');
    expect(chooseLayout(filters({ category: 'festival' }), counts())).toBe('days');
    expect(chooseLayout(filters({ category: 'festival', sort: 'price' }), counts({ months }))).toBe(
      'posters',
    );
    expect(chooseLayout(filters({ category: 'music' }), null)).toBe('days');
    expect(needsFilterMenu(filters({ category: 'festival' }), counts({ months }))).toBe(false);
    expect(
      needsFilterMenu(filters({ category: 'festival', price: 'free' }), counts({ months })),
    ).toBe(true);
  });
});
