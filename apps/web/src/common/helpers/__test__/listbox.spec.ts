import { describe, expect, it } from 'vitest';
import { matching, matchingOrOwn, movedTo, typedTo } from '@/common/helpers/listbox';

const cities = ['Agra', 'Mumbai', 'Mysuru', 'Navi Mumbai'].map((label) => ({ value: label, label }));
const labels = (options: { label: string }[]) => options.map(({ label }) => label);

describe('a list of choices', () => {
  it('finds what holds the words typed, and puts what begins with them first', () => {
    expect(labels(matching(cities.toReversed(), 'mum'))).toEqual(['Mumbai', 'Navi Mumbai']);
    expect(matching(cities, '  ')).toHaveLength(4);
    expect(labels(matching([{ value: 'c', label: 'Café' }], 'cafe'))).toEqual(['Café']);
  });

  it('offers what was typed, unless the list has it', () => {
    expect(matchingOrOwn(cities, ' Alibag ')).toEqual([{ value: 'Alibag', label: "Use 'Alibag'" }]);
    expect(labels(matchingOrOwn(cities, 'mumbai'))).toEqual(['Mumbai', 'Navi Mumbai']);
    expect(matchingOrOwn(cities, '')).toEqual(cities);
  });

  it('jumps to what is typed, and goes round when one letter is repeated', () => {
    expect(typedTo(cities, 0, 'my')).toBe(2);
    expect(typedTo(cities, 0, 'm')).toBe(1);
    expect(typedTo(cities, 1, 'mm')).toBe(2);
    expect(typedTo(cities, 2, 'mmm')).toBe(1);
    expect(typedTo(cities, 2, 'x')).toBe(2);
  });

  it('stops at both ends', () => {
    expect(movedTo('ArrowDown', 3, 4)).toBe(3);
    expect(movedTo('ArrowUp', 0, 4)).toBe(0);
    expect(movedTo('End', 0, 4)).toBe(3);
    expect(movedTo('a', 0, 4)).toBeNull();
  });
});
