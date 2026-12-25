import type { AvailabilityDelta } from '../contracts/availability.ts';
import type { AvailabilityState } from '../types/helpers.ts';

export const isFreeAt = (seats: Uint8Array, index: number): boolean =>
  ((seats[index >> 3] ?? 0) & bitOf(index)) !== 0;

export const setFreeAt = (seats: Uint8Array, index: number, free: boolean): void => {
  const byte = seats[index >> 3] ?? 0;
  seats[index >> 3] = free ? byte | bitOf(index) : byte & ~bitOf(index);
};

/** What a viewer does with a delta. Applying one twice changes nothing. */
export const applyDelta = (
  state: AvailabilityState,
  delta: AvailabilityDelta,
): AvailabilityState => {
  const seats = new Uint8Array(state.seats);
  for (const index of delta.taken) {
    setFreeAt(seats, index, false);
  }
  for (const index of delta.freed) {
    setFreeAt(seats, index, true);
  }
  return {
    seats,
    places: { ...state.places, ...delta.places },
    fullBatches: delta.fullBatches ?? state.fullBatches,
  };
};

const bitOf = (index: number) => 0x80 >> (index & 7);
