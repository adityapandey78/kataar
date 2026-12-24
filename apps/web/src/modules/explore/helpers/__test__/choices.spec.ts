import { describe, expect, it } from 'vitest';
import { categoryChoices, cityChoices } from '@/modules/explore/helpers/choices';
import type { Counts } from '@/modules/explore/types';

const counts: Counts = {
  total: 9,
  cities: [{ name: 'Mumbai', events: 5 }, { name: 'Bengaluru', events: 1 }, { name: 'Mohenjo', events: 1 }],
  categories: [{ category: 'music', events: 5 }, { category: 'other', events: 3 }, { category: 'comedy', events: 1 }],
};
const words = (typed: string) => cityChoices(counts, typed).map(({ label, note }) => (note ? `${label}: ${note}` : label));

describe('what to do', () => {
  it('offers what is on, the fullest first, and never "Other"', () => {
    expect(categoryChoices(counts, null).map(({ label, note }) => [label, note])).toEqual([
      ['All events', undefined],
      ['Music', '5 events'],
      ['Comedy', '1 event'],
    ]);
  });

  it('keeps the chosen one, with nothing on', () => {
    expect(categoryChoices(counts, 'food')[1]).toMatchObject({ value: 'food', note: 'Nothing on right now' });
    expect(categoryChoices(counts, 'other').map(({ value }) => value)).toContain('other');
  });

  it('offers them all while nobody has counted', () => {
    expect(categoryChoices(null, null)).toHaveLength(13);
  });
});

describe('which city', () => {
  it('offers where something is on', () => {
    expect(words(' ')).toEqual(['Across India', 'Mumbai: 5 events', 'Bengaluru: 1 event', 'Mohenjo: 1 event']);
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
