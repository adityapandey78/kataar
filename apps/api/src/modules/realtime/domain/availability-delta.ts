/** What is free for one event: a bit per seat (1 = free, by seat index) and places left per general admission section. */
export interface AvailabilityState {
  seats: Buffer;
  places: Record<string, number>;
}

export interface AvailabilityDelta {
  taken: number[];
  freed: number[];
  places: Record<string, number>;
}

/** Turns '1011…' (one character per seat) into bits, seat 0 first: the layout Valkey's SETBIT uses. */
export function packSeats(free: string): Buffer {
  const seats = Buffer.alloc(Math.ceil(free.length / 8));
  for (let index = 0; index < free.length; index++) {
    if (free[index] === '1') setSeat(seats, index, true);
  }
  return seats;
}

/** Null when nothing changed. Both states must be of the same event, so their seats line up. */
export function deltaBetween(before: AvailabilityState, after: AvailabilityState): AvailabilityDelta | null {
  const delta: AvailabilityDelta = { taken: [], freed: [], places: {} };
  for (let byte = 0; byte < after.seats.length; byte++) {
    const now = after.seats[byte] ?? 0;
    const changed = now ^ (before.seats[byte] ?? 0);
    if (changed === 0) continue;
    for (let bit = 0; bit < 8; bit++) {
      const mask = 0x80 >> bit;
      if (changed & mask) (now & mask ? delta.freed : delta.taken).push(byte * 8 + bit);
    }
  }
  for (const [sectionId, left] of Object.entries(after.places)) {
    if (before.places[sectionId] !== left) delta.places[sectionId] = left;
  }
  const unchanged = delta.taken.length === 0 && delta.freed.length === 0 && Object.keys(delta.places).length === 0;
  return unchanged ? null : delta;
}

/** What a viewer does with a delta. Applying one twice changes nothing. */
export function applyDelta(state: AvailabilityState, delta: AvailabilityDelta): AvailabilityState {
  const seats = Buffer.from(state.seats);
  for (const index of delta.taken) setSeat(seats, index, false);
  for (const index of delta.freed) setSeat(seats, index, true);
  return { seats, places: { ...state.places, ...delta.places } };
}

function setSeat(seats: Buffer, index: number, free: boolean): void {
  const byte = index >> 3;
  const mask = 0x80 >> (index & 7);
  seats[byte] = free ? (seats[byte] ?? 0) | mask : (seats[byte] ?? 0) & ~mask;
}
