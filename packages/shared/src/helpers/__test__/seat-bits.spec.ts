import { describe, expect, it } from 'vitest';
import { applyDelta, isFreeAt } from '../seat-bits.ts';

// Seats 0 to 9, all free but 3 and 9.
const state = {
  seats: Uint8Array.of(0b1110_1111, 0b1000_0000),
  places: { floor: 20, balcony: 5 },
  fullBatches: ['early'],
};

describe('seat bits', () => {
  it('keeps seat 0 in the highest bit of the first byte, and reads past the end as taken', () => {
    expect([0, 3, 8, 9, 99].map((index) => isFreeAt(state.seats, index))).toEqual([
      true,
      false,
      true,
      false,
      false,
    ]);
  });

  it('applies a change without touching the state it came from', () => {
    const next = applyDelta(state, { taken: [0, 8], freed: [3], places: { floor: 18 } });
    expect([0, 3, 8].map((index) => isFreeAt(next.seats, index))).toEqual([false, true, false]);
    expect(next.places).toEqual({ floor: 18, balcony: 5 });
    expect(next.fullBatches).toEqual(['early']);
    expect(isFreeAt(state.seats, 0)).toBe(true);
  });

  it('copies a Node Buffer too, whose slice() would share its memory', () => {
    const seats = Buffer.from(state.seats);
    applyDelta({ ...state, seats }, { taken: [0], freed: [], places: {} });
    expect(isFreeAt(seats, 0)).toBe(true);
  });

  it('gives the same result when a change arrives twice', () => {
    const delta = { taken: [1], freed: [9], places: {}, fullBatches: [] };
    expect(applyDelta(applyDelta(state, delta), delta)).toEqual(applyDelta(state, delta));
  });
});
