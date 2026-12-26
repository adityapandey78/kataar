import { describe, expect, it } from 'vitest';
import { findMatches, findMatchesOrTyped } from '@/common/helpers/option-search';

const cities = ['Agra', 'Mumbai', 'Mysuru', 'Navi Mumbai'].map((label) => ({
  value: label,
  label,
}));
const labels = (options: { label: string }[]) => options.map(({ label }) => label);

describe('a list of choices', () => {
  it('finds what holds the words typed, and puts what begins with them first', () => {
    expect(labels(findMatches(cities.toReversed(), 'mum'))).toEqual(['Mumbai', 'Navi Mumbai']);
    expect(findMatches(cities, '  ')).toHaveLength(4);
    expect(labels(findMatches([{ value: 'c', label: 'Café' }], 'cafe'))).toEqual(['Café']);
  });

  it('offers what was typed, unless the list has it', () => {
    expect(findMatchesOrTyped(cities, ' Alibag ')).toEqual([
      { value: 'Alibag', label: "Use 'Alibag'" },
    ]);
    expect(labels(findMatchesOrTyped(cities, 'mumbai'))).toEqual(['Mumbai', 'Navi Mumbai']);
    expect(findMatchesOrTyped(cities, '')).toEqual(cities);
  });
});
