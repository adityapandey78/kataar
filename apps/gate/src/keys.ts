import { roomKeys } from '@kataar/shared';

/** Everything the gate keeps of one room, on one shard with what the API writes. */
export const gateKeys = (eventId: string) => ({
  ...roomKeys(eventId),
  /** The highest number given. */
  last: `room:{${eventId}}:last`,
  /** Buyer to number. */
  places: `room:{${eventId}}:places`,
  /** Until when each buyer who was let in may choose. */
  admitted: `room:{${eventId}}:admitted`,
  /** `seed` and `size` of the draw, how many were `called` and `arrived`, and the `rate`. */
  queue: `room:{${eventId}}:queue`,
  /** What `called` and `arrived` were in the last seconds. */
  calls: `room:{${eventId}}:calls`,
  /** The process that calls in this second. */
  caller: `room:{${eventId}}:caller`,
});
