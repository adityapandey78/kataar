import { describe, expect, it } from 'vitest';
import { NO_FILTERS } from '@/modules/explore/helpers/filters';
import { hasFilters, isSmall, isStrolling, languageChoices, priceChoices, typeChoices } from '@/modules/explore/helpers/page';
import type { Counts, Filters } from '@/modules/explore/types';

const counts = (more: Partial<Counts> = {}): Counts => ({ total: 50, cities: [], categories: [], types: [], languages: [], prices: { lowestMinor: 0, highestMinor: 300_000 }, ...more });
const filters = (more: Partial<Filters>): Filters => ({ ...NO_FILTERS, ...more });

describe('a page of Explore', () => {
  it('is for strolling while nothing but a city is chosen', () => {
    expect(isStrolling(filters({ city: 'Pune' }))).toBe(true);
    for (const more of [{ q: 'raga' }, { when: 'weekend' }, { sort: 'new' }, { price: 'free' }, { language: 'hi' }] as const) expect(isStrolling(filters(more))).toBe(false);
  });

  it('has no search in a city with up to seven events, and filters from twelve', () => {
    expect([1, 7, 8].map((total) => isSmall(filters({ city: 'Pune' }), counts({ total })))).toEqual([true, true, false]);
    for (const more of [{}, { city: 'Pune', category: 'comedy' }] as const) expect(isSmall(filters(more), counts({ total: 2 }))).toBe(false);
    expect([11, 12].map((total) => hasFilters(NO_FILTERS, counts({ total })))).toEqual([false, true]);
    expect(hasFilters(filters({ price: 'free' }), counts({ total: 1 }))).toBe(true);
  });
});

describe('what can be chosen', () => {
  it('leaves out a price that every event stays under, or none', () => {
    expect(priceChoices(counts(), null)).toEqual(['free', '500', '1000', '2500']);
    expect(priceChoices(counts({ prices: { lowestMinor: 40_000, highestMinor: 90_000 } }), null)).toEqual(['500']);
    expect(priceChoices(counts({ prices: { lowestMinor: 0, highestMinor: 0 } }), null)).toEqual([]);
    expect(priceChoices(counts({ prices: { lowestMinor: 0, highestMinor: 0 } }), '500')).toEqual(['500']);
    expect(priceChoices(null, null)).toHaveLength(4);
  });

  it('leaves out languages when there is one for everything', () => {
    const hindi = { language: 'hi' as const, events: 50 };
    expect(languageChoices(counts({ languages: [hindi] }), null)).toEqual([]);
    expect(languageChoices(counts({ languages: [{ ...hindi, events: 20 }] }), null)).toEqual(['hi']);
    expect(languageChoices(counts({ languages: [hindi, { language: 'mr', events: 2 }] }), 'ta')).toEqual(['ta', 'hi', 'mr']);
  });

  it('has the types of a category once two of them have three events, those of a second category too', () => {
    const types = [{ type: 'garba' as const, events: 9 }, { type: 'social-dance' as const, events: 3 }, { type: 'treks' as const, events: 30 }];
    const labels = (more: Partial<Filters>, found = types) => typeChoices(filters(more), counts({ types: found })).map(({ type }) => type);
    expect(labels({ category: 'dance' })).toEqual(['garba', 'social-dance']);
    expect(labels({ type: 'social-dance' })).toEqual(['garba', 'social-dance']);
    expect(labels({ category: 'outdoors' })).toEqual([]);
    expect(labels({})).toEqual([]);
  });
});
