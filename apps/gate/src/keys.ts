import { roomKeys } from '@kataar/shared';

/** Everything the gate keeps of one room, on one shard with what the API writes. */
export const gateKeys = (eventId: string) => ({
  ...roomKeys(eventId),
  /** What `called` and `arrived` were in the last seconds. */
  calls: `room:{${eventId}}:calls`,
  /** The process that calls in this second. */
  caller: `room:{${eventId}}:caller`,
});
