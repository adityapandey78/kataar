import { describe, expect, it } from 'vitest';
import { move } from '@/modules/event/helpers/seat-keys';

// Row A has 4 seats, row B has 8 and is centred under it
const rows = [
  { label: 'A', firstIndex: 100, seats: 4 },
  { label: 'B', firstIndex: 104, seats: 8 },
];

describe('move', () => {
  it('stays inside the row sideways', () => {
    expect(move(rows, 100, 'ArrowLeft')).toBe(100);
    expect(move(rows, 103, 'ArrowRight')).toBe(103);
    expect(move(rows, 104, 'End')).toBe(111);
  });

  it('keeps the on-screen column between rows of different lengths', () => {
    expect(move(rows, 100, 'ArrowDown')).toBe(106);
    expect(move(rows, 106, 'ArrowUp')).toBe(100);
    expect(move(rows, 111, 'ArrowUp')).toBe(103);
  });

  it('ignores other keys', () => {
    expect(move(rows, 100, 'a')).toBeNull();
  });
});
