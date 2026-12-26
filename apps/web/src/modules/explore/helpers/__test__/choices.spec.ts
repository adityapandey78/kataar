import { describe, expect, it } from 'vitest';
import {
  categoryChoices,
  sortedCategoryChoices,
  cityChoices,
  chooseCategory,
} from '@/modules/explore/helpers/choices';
import { NO_FILTERS } from '@/modules/explore/helpers/filters';
import type { Counts } from '@/modules/explore/types/explore';

const counts: Counts = {
  total: 9,
  cities: [
    { name: 'Mumbai', events: 5 },
    { name: 'Bengaluru', events: 1 },
    { name: 'Mohenjo', events: 1 },
  ],
  categories: [
    { category: 'music', events: 5 },
    { category: 'other', events: 3 },
    { category: 'comedy', events: 1 },
  ],
  types: [],
  languages: [],
  settings: [],
  forChildren: 0,
  months: [],
  prices: null,
};
const words = (typed: string) =>
  cityChoices(counts, typed).map(({ label, note }) => (note ? `${label}: ${note}` : label));

describe('what to do', () => {
  it('offers what is on, the fullest first, and never "Other"', () => {
    expect(categoryChoices(counts, null).map(({ label, note }) => [label, note])).toEqual([
      ['All events', undefined],
      ['Music', '5 events'],
      ['Comedy', '1 event'],
    ]);
  });

  it('keeps the chosen one, with nothing on', () => {
    expect(categoryChoices(counts, 'food')[1]).toMatchObject({
      value: 'food',
      note: 'Nothing on right now',
    });
    expect(categoryChoices(counts, 'other').map(({ value }) => value)).toContain('other');
  });

  it('takes along what is about the person, and leaves what the other category does not know', () => {
    const treks = {
      ...NO_FILTERS,
      type: 'treks' as const,
      level: 'easy' as const,
      forChildren: true,
    };
    expect(chooseCategory(treks, 'music')).toEqual({
      ...NO_FILTERS,
      category: 'music',
      forChildren: true,
    });
    expect(chooseCategory({ ...NO_FILTERS, language: 'hi', price: 'free' }, 'outdoors')).toEqual({
      ...NO_FILTERS,
      category: 'outdoors',
      price: 'free',
    });
  });

  it('offers them all while nobody has counted', () => {
    expect(categoryChoices(null, null)).toHaveLength(13);
  });
});

describe('the row of kinds', () => {
  const row = (
    chosen: Parameters<typeof sortedCategoryChoices>[1],
    events: Counts['categories'] = counts.categories,
  ) => sortedCategoryChoices({ ...counts, categories: events }, chosen).map(({ label }) => label);

  it('has the same order on every list, whatever is the fullest', () => {
    const [music, comedy, food] = [
      { category: 'music', events: 1 } as const,
      { category: 'comedy', events: 9 } as const,
      { category: 'food', events: 5 } as const,
    ];
    expect(row(null, [comedy, food, music])).toEqual(['All events', 'Music', 'Comedy', 'Food']);
    expect(row(null, [music, food, comedy])).toEqual(['All events', 'Music', 'Comedy', 'Food']);
  });

  it('keeps the chosen one, with nothing on', () => {
    expect(row('dance')).toEqual(['All events', 'Music', 'Comedy', 'Dance']);
  });

  it('is not there when nothing is on, and stays with one kind, or a press on "All events" would take itself away', () => {
    expect(row(null, [])).toEqual([]);
    expect(row(null, [{ category: 'other', events: 3 }])).toEqual([]);
    expect(row(null, [{ category: 'music', events: 5 }])).toEqual(['All events', 'Music']);
  });
});

describe('which city', () => {
  it('offers where something is on', () => {
    expect(words(' ')).toEqual([
      'Across India',
      'Mumbai: 5 events',
      'Bengaluru: 1 event',
      'Mohenjo: 1 event',
    ]);
  });

  it('finds a city by a suburb, another name and its state, and says which', () => {
    expect(words('thane')).toEqual(['Mumbai (Thane): 5 events']);
    expect(words('banga')).toEqual(['Bengaluru (Bangalore): 1 event']);
    expect(words('kerala')).toContain('Munnar: Nothing on right now');
  });

  it('finds one that only its organizer knows, and puts those with events first', () => {
    expect(words('moh')).toEqual(['Mohenjo: 1 event', 'Chandigarh (Mohali): Nothing on right now']);
    expect(words('zzz')).toEqual([]);
  });
});
