import { type AvailabilityDelta, type AvailabilityState, setFreeAt } from '@kataar/shared';

const FREE_SEAT = '1';

/** Turns '1011…' (one character per seat) into bits, seat 0 first: the layout Valkey's SETBIT uses. */
export const packSeats = (free: string): Buffer => {
  const seats = Buffer.alloc(Math.ceil(free.length / 8));
  for (let index = 0; index < free.length; index++) {
    if (free[index] === FREE_SEAT) {
      setFreeAt(seats, index, true);
    }
  }
  return seats;
};

/** Null when nothing changed. Both states must be of the same event, so their seats line up. */
export const deltaBetween = (
  before: AvailabilityState,
  after: AvailabilityState,
): AvailabilityDelta | null => {
  const delta: AvailabilityDelta = { taken: [], freed: [], places: {} };
  for (let byte = 0; byte < after.seats.length; byte++) {
    const now = after.seats[byte] ?? 0;
    const changed = now ^ (before.seats[byte] ?? 0);
    if (changed === 0) {
      continue;
    }
    for (let bit = 0; bit < 8; bit++) {
      const mask = 0x80 >> bit;
      if ((changed & mask) === 0) {
        continue;
      }
      const seatIndex = byte * 8 + bit;
      if (now & mask) {
        delta.freed.push(seatIndex);
      } else {
        delta.taken.push(seatIndex);
      }
    }
  }
  for (const [sectionId, left] of Object.entries(after.places)) {
    if (before.places[sectionId] !== left) {
      delta.places[sectionId] = left;
    }
  }
  if (before.fullBatches.join() !== after.fullBatches.join()) {
    delta.fullBatches = after.fullBatches;
  }
  const hasChanged =
    delta.taken.length > 0 ||
    delta.freed.length > 0 ||
    Object.keys(delta.places).length > 0 ||
    delta.fullBatches !== undefined;
  return hasChanged ? delta : null;
};
