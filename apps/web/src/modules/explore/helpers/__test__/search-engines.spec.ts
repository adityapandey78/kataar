import { describe, expect, it } from 'vitest';
import { NO_FILTERS } from '@/modules/explore/helpers/filters';
import { isForSearchEngines, listsForSearchEngines, searchText, searchTitle } from '@/modules/explore/helpers/search-engines';
import type { Filters } from '@/modules/explore/types';

const filters = (some: Partial<Filters>): Filters => ({ ...NO_FILTERS, ...some });

describe('what search engines are shown', () => {
  it.each<[Partial<Filters>, number | null, boolean]>([
    [{}, 0, true],
    [{ city: 'Pune' }, 4, false],
    [{ city: 'Pune' }, 5, true],
    [{ category: 'comedy' }, 5, true],
    [{ city: 'Pune', category: 'comedy' }, 2, false],
    [{ city: 'Pune', category: 'comedy' }, 3, true],
    [{ city: 'Pune', when: 'weekend' }, 3, true],
    [{ city: 'Mumbai', type: 'garba' }, 3, true],
    // Finer than that they are the same lists again
    [{ city: 'Pune', category: 'comedy', when: 'weekend' }, 99, false],
    [{ city: 'Pune', type: 'stand-up' }, 99, false],
    [{ q: 'raga' }, 99, false],
    [{ sort: 'new' }, 99, false],
    // Nobody could count: an outage must not take us off every search engine, nor put anything else on it
    [{ city: 'Pune' }, null, true],
    [{ q: 'raga' }, null, false],
  ])('%o with %s events: %s', (some, total, expected) => {
    expect(isForSearchEngines(filters(some), total)).toBe(expected);
  });

  it.each<[Partial<Filters>, string | null, string]>([
    [{}, null, "What's on across India: events and tickets"],
    [{ city: 'Pune' }, 'Pune', "What's on in Pune: events and tickets"],
    [{ category: 'comedy' }, 'Pune', 'Comedy in Pune: dates and tickets'],
    [{ type: 'garba' }, 'Mumbai', 'Garba and dandiya in Mumbai: dates and tickets'],
    [{ when: 'weekend' }, 'Pune', "This weekend in Pune: what's on"],
    [{ category: 'comedy', when: 'weekend' }, 'Pune', 'Comedy in Pune, this weekend'],
    [{ price: 'free' }, 'Pune', 'Free events in Pune: what you can go to'],
    [{ category: 'nightlife' }, 'Thiruvananthapuram', 'Parties and nightlife in Thiruvananthapuram'],
    // Anybody can write a link, and it would be their words under our name
    [{ q: 'Kataar refund desk, call 98' }, 'Pune', 'Search in Pune'],
    [{ q: 'raga' }, null, 'Search across India'],
  ])('%o in %s is called "%s"', (some, city, expected) => {
    expect(searchTitle(filters({ city, ...some }), city)).toBe(expected);
  });

  it('names only what there is', () => {
    const categories = (['comedy', 'music', 'food', 'talk', 'other'] as const).map((category) => ({ category, events: 2 }));
    const counts = { total: 8, cities: [], categories, types: [], languages: [], prices: null };
    expect(searchText(filters({ city: 'Pune' }), 'Pune', counts)).toBe('Comedy, music, food and more in Pune. See dates, prices and what is left, and book on Kataar.');
    expect(searchText(filters({ category: 'comedy' }), null, counts)).toBe('Comedy across India, soonest first. See dates, prices and what is left, and book on Kataar.');
  });
});

it('the sitemap has every list with enough in it, and each once', () => {
  const group = { city: 'Mumbai', category: 'festival', type: 'garba', events: 3 } as const;
  expect(listsForSearchEngines([])).toEqual(['/explore']);
  expect(listsForSearchEngines([group, { city: 'bombay', category: 'comedy', type: 'stand-up', events: 2 }, { city: 'Hampi Bazaar', category: 'other', type: null, events: 9 }]).toSorted()).toEqual([
    '/explore',
    // Two of comedy in Mumbai are too few, but Mumbai has five of everything
    '/explore/mumbai',
    '/explore/mumbai/dance',
    '/explore/mumbai/festivals',
    '/explore/mumbai/garba',
  ]);
});
