import { describe, expect, it } from 'vitest';
import { CITIES, EVENT_CATEGORIES, EVENT_TYPES } from '@kataar/shared';
import { NAMED_DAYS } from '@/modules/explore/constants/filters';
import { exploreHref, readAddress, ADDRESS_WORDS } from '@/modules/explore/helpers/address';
import { NO_FILTERS } from '@/modules/explore/helpers/filters';
import { type Filters } from '@/modules/explore/types/explore';

const read = (href: string) => {
  const { pathname, searchParams } = new URL(href, 'https://kataar.invalid');
  return readAddress(pathname, Object.fromEntries(searchParams));
};
const href = (filters: Partial<Filters>) => exploreHref({ ...NO_FILTERS, ...filters });

describe('the address of a list', () => {
  it.each<[Partial<Filters>, string]>([
    [{}, '/explore'],
    [{ city: 'Pune' }, '/explore/pune'],
    [{ city: 'Delhi NCR' }, '/explore/delhi-ncr'],
    [{ category: 'festival' }, '/explore/festivals'],
    [{ city: 'Pune', category: 'comedy', when: 'weekend' }, '/explore/pune/comedy/this-weekend'],
    [{ city: 'Mumbai', type: 'garba', price: 'free' }, '/explore/mumbai/garba/free'],
    [
      { city: 'Pune', type: 'treks', price: '500', sort: 'price' },
      '/explore/pune?type=treks&price=500&sort=price',
    ],
    [{ q: 'raga & roll', city: 'Pune' }, '/explore/pune?q=raga+%26+roll'],
    [{ when: { from: '2027-01-10', to: '2027-01-12' } }, '/explore?from=2027-01-10&to=2027-01-12'],
    [
      { city: 'Pune', category: 'outdoors', level: 'easy', forChildren: true },
      '/explore/pune/outdoors?children=yes&level=easy',
    ],
    [
      { category: 'festival', when: { from: '2027-01-01', to: '2027-01-31' } },
      '/explore/festivals?from=2027-01-01&to=2027-01-31',
    ],
    [
      { city: 'Pune', setting: 'outdoors', picked: true },
      '/explore/pune?setting=outdoors&picked=yes',
    ],
    // No word of ours, so it does not look like one
    [{ city: 'Hampi Bazaar', category: 'other' }, '/explore?category=other&city=Hampi+Bazaar'],
  ])('of %o', (filters, expected) => {
    expect(href(filters)).toBe(expected);
    expect(read(expected)).toEqual({ ...NO_FILTERS, ...filters });
  });

  it('is found by every other way to write it', () => {
    const same = [
      '/explore/bangalore/comedy/this-weekend',
      '/explore/this-weekend/Comedy/bengaluru',
      '/explore?city=bangalore&category=comedy&when=weekend',
      '/explore/comedy?when=weekend&city=Bengaluru&utm_source=x',
    ];
    expect(new Set(same.map((other) => exploreHref(read(other)!)))).toEqual(
      new Set(['/explore/bengaluru/comedy/this-weekend']),
    );
    // Only an outing says how hard it is
    expect(exploreHref(read('/explore/pune/comedy?level=easy')!)).toBe('/explore/pune/comedy');
    // A type says more than its category
    expect(exploreHref(read('/explore/pune/comedy?type=stand-up')!)).toBe(
      '/explore/pune?type=stand-up',
    );
  });

  it.each([
    '/explore/atlantis',
    '/explore/pune/goa',
    '/explore/pune/comedy/music',
    '/explore/how',
    '/explorers-club/events/1',
    '/explore/pune/comedy/extra',
    '/explore/pune/treks',
  ])('is not %s', (address) => {
    expect(read(address)).toBeNull();
  });

  it('leads every city, kind and day back to itself', () => {
    const lists: Partial<Filters>[] = [
      ...CITIES.map(({ name }) => ({ city: name })),
      ...EVENT_CATEGORIES.map((category) => ({ category })),
      ...EVENT_TYPES.map((type) => ({ type })),
      ...NAMED_DAYS.map((when) => ({ when })),
    ];
    expect(lists.filter((filters) => exploreHref(read(href(filters))!) !== href(filters))).toEqual(
      [],
    );
    expect(lists.map((filters) => read(href(filters)))).toEqual(
      lists.map((filters) => ({ ...NO_FILTERS, ...filters })),
    );
  });

  it('has no word that means two things, or that a page of its own will need', () => {
    const words = ADDRESS_WORDS.map(([word]) => word);
    expect(words.filter((word, at) => words.indexOf(word) !== at)).toEqual([]);
    expect(words.filter((word) => !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(word))).toEqual([]);
    expect(
      words.filter((word) =>
        ['how', 'picks', 'new', 'map', 'near-me', 'all', 'online'].includes(word),
      ),
    ).toEqual([]);
  });
});
