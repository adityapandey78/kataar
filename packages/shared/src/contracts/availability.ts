export interface AvailabilityDelta {
  /** Seat indexes. */
  taken: number[];
  freed: number[];
  /** Places left, for each standing section that changed. */
  places: Record<string, number>;
}

/** The live seat map's server-sent events by name. */
export interface LiveMessages {
  /** `seats`: the bits of helpers/seat-bits.ts, in base64. */
  snapshot: { seats: string; places: Record<string, number> };
  delta: AvailabilityDelta;
}
