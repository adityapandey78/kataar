import { describe, expect, it } from 'vitest';
import { countFree, fromSnapshot, isSeatFree, withDelta } from '../availability';

// Seats 0 to 9, all free but 3 and 9: bits 11101111 10000000.
const snapshot = fromSnapshot({ seats: btoa(String.fromCharCode(0b1110_1111, 0b1000_0000)), places: { floor: 20 } });
const rows = [
  { label: 'A', firstIndex: 0, seats: 5 },
  { label: 'B', firstIndex: 5, seats: 5 },
];

describe('availability', () => {
  it('reads seats as the API packs them', () => {
    expect(Array.from({ length: 10 }, (_, index) => isSeatFree(snapshot, index))).toEqual([true, true, true, false, true, true, true, true, true, false]);
    expect(countFree(snapshot, rows)).toBe(8);
  });

  it('applies a change without touching the state it came from', () => {
    const next = withDelta(snapshot, { taken: [0, 8], freed: [3], places: { floor: 18 } });
    expect([isSeatFree(next, 0), isSeatFree(next, 8), isSeatFree(next, 3), next.places.floor]).toEqual([false, false, true, 18]);
    expect(isSeatFree(snapshot, 0)).toBe(true);
  });

  it('gives the same result when a change arrives twice', () => {
    const delta = { taken: [1], freed: [9], places: {} };
    expect(withDelta(withDelta(snapshot, delta), delta)).toEqual(withDelta(snapshot, delta));
  });
});
