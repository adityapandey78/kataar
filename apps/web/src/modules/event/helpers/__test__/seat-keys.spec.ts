import { describe, expect, it } from 'vitest';
import { findFreeSeat, findNextSeat } from '@/modules/event/helpers/seat-keys';

// Row A has 4 seats, row B has 8 and is centred under it
const rows = [
  { label: 'A', firstIndex: 100, seats: 4 },
  { label: 'B', firstIndex: 104, seats: 8 },
];

describe('move', () => {
  it('stays inside the row sideways', () => {
    expect(findNextSeat(rows, 100, 'ArrowLeft')).toBe(100);
    expect(findNextSeat(rows, 103, 'ArrowRight')).toBe(103);
    expect(findNextSeat(rows, 104, 'End')).toBe(111);
  });

  it('keeps the on-screen column between rows of different lengths', () => {
    expect(findNextSeat(rows, 100, 'ArrowDown')).toBe(106);
    expect(findNextSeat(rows, 106, 'ArrowUp')).toBe(100);
    expect(findNextSeat(rows, 111, 'ArrowUp')).toBe(103);
  });

  it('ignores other keys', () => {
    expect(findNextSeat(rows, 100, 'a')).toBeNull();
  });
});

describe('the next free seat', () => {
  const find = (free: number[], selected: number[] = []) =>
    findFreeSeat(rows, 103, {
      isFree: (index) => free.includes(index),
      isSelected: (index) => selected.includes(index),
    });

  it('comes after the seat one is at, and from the start again when none does', () => {
    expect(find([101, 106, 108])).toBe(106);
    expect(find([101, 103])).toBe(101);
  });

  it('is none that is taken or already picked', () => {
    expect(find([106, 108], [106])).toBe(108);
    expect(find([106], [106])).toBeUndefined();
  });
});
