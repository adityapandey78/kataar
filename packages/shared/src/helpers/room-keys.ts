/** Which events have a waiting room now: event to organization. Written by the API, read by the gate. */
export const ROOMS_KEY = 'rooms';

/** What the API and the gate tell each other about one room, in Valkey. The braces put all of a room on one shard. */
export const roomKeys = (eventId: string) => ({
  /** A RoomEvent as JSON, from the API. It ends by itself when the API stops. */
  event: `room:{${eventId}}:event`,
  /** How long holds of this event took a moment ago, in milliseconds: API process to p99. Each entry ends by itself. */
  holdSpeed: `room:{${eventId}}:hold-speed`,
  /** Who is choosing seats now, by when their time is up. */
  inside: `room:{${eventId}}:inside`,
});
