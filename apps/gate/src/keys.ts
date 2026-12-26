import { roomKeys } from '@kataar/shared';

/** Everything the gate keeps of one room, on one shard with what the API writes. */
export const gateKeys = (eventId: string) => ({
  ...roomKeys(eventId),
  calls: `room:{${eventId}}:calls`,
  caller: `room:{${eventId}}:caller`,
});
