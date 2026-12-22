import type { SeatMapRow } from '@/common/types/event';

/** What is free: one bit per seat (1 = free, seat 0 in the highest bit) and places left per standing section. */
export interface Availability {
  seats: Uint8Array;
  places: Record<string, number>;
}

/** The API's `snapshot` and `delta` messages (apps/api/src/modules/realtime). */
export interface SnapshotMessage {
  seats: string;
  places: Record<string, number>;
}
export interface DeltaMessage {
  taken: number[];
  freed: number[];
  places: Record<string, number>;
}

export const fromSnapshot = (message: SnapshotMessage): Availability => ({
  seats: Uint8Array.from(atob(message.seats), (character) => character.charCodeAt(0)),
  places: message.places,
});

export function withDelta(current: Availability, delta: DeltaMessage): Availability {
  const seats = current.seats.slice();
  for (const index of delta.taken) seats[index >> 3] = (seats[index >> 3] ?? 0) & ~bitOf(index);
  for (const index of delta.freed) seats[index >> 3] = (seats[index >> 3] ?? 0) | bitOf(index);
  return { seats, places: { ...current.places, ...delta.places } };
}

export const isSeatFree = ({ seats }: Availability, index: number) => ((seats[index >> 3] ?? 0) & bitOf(index)) !== 0;

export function countFree(availability: Availability, rows: SeatMapRow[]): number {
  let free = 0;
  for (const row of rows) {
    for (let index = row.firstIndex; index < row.firstIndex + row.seats; index++) if (isSeatFree(availability, index)) free++;
  }
  return free;
}

const bitOf = (index: number) => 0x80 >> (index & 7);
