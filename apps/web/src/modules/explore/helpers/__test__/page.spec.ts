import { describe, expect, it } from 'vitest';
import { NO_FILTERS } from '@/modules/explore/helpers/filters';
import {
  asksForChildren,
  hasFilters,
  isSmall,
  isStrolling,
  languageChoices,
  priceChoices,
  settingChoices,
  typeChoices,
  viewOf,
} from '@/modules/explore/helpers/page';
import type { Counts, Filters } from '@/modules/explore/types/explore';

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

describe('a page of Explore', () => {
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
    expect([1, 7, 8].map((total) => isSmall(filters({ city: 'Pune' }), counts({ total })))).toEqual(
      [true, true, false],
    );
    for (const more of [{}, { city: 'Pune', category: 'comedy' }] as const) {
      expect(isSmall(filters(more), counts({ total: 2 }))).toBe(false);
    }
    expect([11, 12].map((total) => hasFilters(NO_FILTERS, counts({ total })))).toEqual([
      false,
      true,
    ]);
    expect(hasFilters(filters({ price: 'free' }), counts({ total: 1 }))).toBe(true);
  });
});

describe('what can be chosen', () => {
  it('leaves out a price that every event stays under, or none', () => {
    expect(priceChoices(counts(), null)).toEqual(['free', '500', '1000', '2500']);
    expect(
      priceChoices(counts({ prices: { lowestMinor: 40_000, highestMinor: 90_000 } }), null),
    ).toEqual(['500']);
    expect(priceChoices(counts({ prices: { lowestMinor: 0, highestMinor: 0 } }), null)).toEqual([]);
    expect(priceChoices(counts({ prices: { lowestMinor: 0, highestMinor: 0 } }), '500')).toEqual([
      '500',
    ]);
    expect(priceChoices(null, null)).toHaveLength(4);
  });

  it('leaves out languages when there is one for everything', () => {
    const hindi = { language: 'hi' as const, events: 50 };
    expect(languageChoices(counts({ languages: [hindi] }), NO_FILTERS)).toEqual([]);
    expect(languageChoices(counts({ languages: [{ ...hindi, events: 20 }] }), NO_FILTERS)).toEqual([
      'hi',
    ]);
    // Nobody chooses a trek by it
    expect(
      languageChoices(
        counts({ languages: [{ ...hindi, events: 20 }] }),
        filters({ type: 'treks' }),
      ),
    ).toEqual([]);
    expect(
      languageChoices(
        counts({ languages: [hindi, { language: 'mr', events: 2 }] }),
        filters({ language: 'ta' }),
      ),
    ).toEqual(['ta', 'hi', 'mr']);
  });

  it('leaves out children and places where every event is the same, unless they are chosen', () => {
    expect(
      [0, 1, 50].map((forChildren) => asksForChildren(counts({ forChildren }), false)),
    ).toEqual([false, true, false]);
    expect(asksForChildren(counts({ total: 2, forChildren: 2 }), true)).toBe(true);
    const held = (indoors: number, outdoors: number) =>
      counts({
        settings: [
          { setting: 'indoors', events: indoors },
          { setting: 'outdoors', events: outdoors },
        ],
      });
    expect(settingChoices(held(20, 30), null)).toEqual(['indoors', 'outdoors']);
    expect(settingChoices(held(50, 3), null)).toEqual(['indoors', 'outdoors']);
    expect(
      settingChoices(counts({ settings: [{ setting: 'outdoors', events: 50 }] }), null),
    ).toEqual([]);
    expect(
      settingChoices(counts({ settings: [{ setting: 'outdoors', events: 4 }] }), null),
    ).toEqual(['outdoors']);
    expect(settingChoices(counts(), 'indoors')).toEqual(['indoors']);
    expect(settingChoices(null, null)).toEqual([]);
  });

  it('lays outings out by weekend and festivals by month, once there are enough', () => {
    const months = [{ month: '2027-01', events: 6 }];
    expect(viewOf(filters({ category: 'outdoors', city: 'Pune' }), counts())).toBe('weekends');
    expect(viewOf(filters({ type: 'treks' }), counts())).toBe('weekends');
    expect(viewOf(filters({ category: 'outdoors', sort: 'price' }), counts())).toBe('rows');
    expect(viewOf(filters({ category: 'festival' }), counts({ months }))).toBe('months');
    expect(viewOf(filters({ category: 'festival' }), null)).toBe('months');
    expect(viewOf(filters({ category: 'festival' }), counts())).toBe('days');
    expect(viewOf(filters({ category: 'festival', sort: 'price' }), counts({ months }))).toBe(
      'posters',
    );
    expect(viewOf(filters({ category: 'music' }), null)).toBe('days');
    expect(hasFilters(filters({ category: 'festival' }), counts({ months }))).toBe(false);
    expect(hasFilters(filters({ category: 'festival', price: 'free' }), counts({ months }))).toBe(
      true,
    );
  });

  it('has the types of a category once two of them have three events, those of a second category too', () => {
    const types = [
      { type: 'garba' as const, events: 9 },
      { type: 'social-dance' as const, events: 3 },
      { type: 'treks' as const, events: 30 },
    ];
    const labels = (more: Partial<Filters>, found = types) =>
      typeChoices(filters(more), counts({ types: found })).map(({ type }) => type);
    expect(labels({ category: 'dance' })).toEqual(['garba', 'social-dance']);
    expect(labels({ type: 'social-dance' })).toEqual(['garba', 'social-dance']);
    expect(labels({ category: 'outdoors' })).toEqual([]);
    expect(labels({})).toEqual([]);
  });
});
