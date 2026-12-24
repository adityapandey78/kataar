/** Which events have a waiting room now: event to organization. Written by the API, read by the gate. */
export const ROOMS_KEY = 'rooms';

/** What both the API and the gate read of one room, in Valkey. The braces put all of a room on one shard. */
export const roomKeys = (eventId: string) => ({
  /** A RoomEvent as JSON, from the API. It ends by itself when the API stops. */
  event: `room:{${eventId}}:event`,
  /** How long holds of this event took a moment ago, in milliseconds: API process to p99. Each entry ends by itself. */
  holdSpeed: `room:{${eventId}}:hold-speed`,
  /** Who is choosing seats now, by when their time is up. */
  inside: `room:{${eventId}}:inside`,
  /** Buyer to number. */
  places: `room:{${eventId}}:places`,
  /** Until when each buyer who was let in may choose. */
  admitted: `room:{${eventId}}:admitted`,
  /** The highest number the gate has given. */
  last: `room:{${eventId}}:last`,
  /** From the gate: `seed` and `size` of the draw, how many were `called` and `arrived`, and the `rate`. */
  queue: `room:{${eventId}}:queue`,
  /** From the gate, for the fairness report: whole minutes since the opening to how many of the draw came in then. */
  waits: `room:{${eventId}}:waits`,
});
