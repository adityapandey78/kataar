import { type AvailabilityState, isFreeAt, type LiveMessages } from '@kataar/shared';
import type { SeatMapRow } from '@/common/types/event';

export const fromSnapshot = (message: LiveMessages['snapshot']): AvailabilityState => ({
  seats: Uint8Array.from(atob(message.seats), (character) => character.charCodeAt(0)),
  places: message.places,
  fullBatches: message.fullBatches,
});

export const countFree = (seats: Uint8Array, rows: SeatMapRow[]): number => {
  let free = 0;
  for (const row of rows) {
    for (let index = row.firstIndex; index < row.firstIndex + row.seats; index++) {
      if (isFreeAt(seats, index)) {
        free++;
      }
    }
  }
  return free;
};
