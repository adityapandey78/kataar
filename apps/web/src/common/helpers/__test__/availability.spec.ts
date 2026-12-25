import { describe, expect, it } from 'vitest';
import { isFreeAt } from '@kataar/shared';
import { countFree, fromSnapshot } from '@/common/helpers/availability';

// Seats 0 to 9, all free but 3 and 9: bits 11101111 10000000.
const snapshot = fromSnapshot({
  seats: btoa(String.fromCharCode(0b1110_1111, 0b1000_0000)),
  places: { floor: 20 },
  fullBatches: [],
});
const rows = [
  { label: 'A', firstIndex: 0, seats: 5 },
  { label: 'B', firstIndex: 5, seats: 5 },
];

describe('availability', () => {
  it('reads seats as the API packs them', () => {
    expect(Array.from({ length: 10 }, (_, index) => isFreeAt(snapshot.seats, index))).toEqual([
      true,
      true,
      true,
      false,
      true,
      true,
      true,
      true,
      true,
      false,
    ]);
    expect(countFree(snapshot.seats, rows)).toBe(8);
  });
});
