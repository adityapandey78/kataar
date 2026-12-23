/** What each signed note between the API, the gate and the buyer's browser is good for. */
export type NotePurpose = 'pass' | 'place' | 'admission';

/** `sold_out` can end again: tickets come back when someone does not pay. */
export type RoomState = 'waiting' | 'open' | 'sold_out' | 'closed';

/** How long a buyer who was called may choose seats. */
export const ADMISSION_MS = 10 * 60 * 1000;
/** The request header a buyer's admission travels in. */
export const ADMISSION_HEADER = 'x-kataar-admission';
