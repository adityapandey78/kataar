import type { SectionKind } from '../constants/event.ts';

/** Places left as counts, for organizers. */
export interface EventAvailability {
  eventId: string;
  sections: { sectionId: string; kind: SectionKind; capacity: number; available: number }[];
}

export interface AvailabilityDelta {
  /** Seat indexes. */
  taken: number[];
  freed: number[];
  /** Places left, for each standing section that changed. */
  places: Record<string, number>;
  /** All batches without a ticket left, when that has changed. */
  fullBatches?: string[];
}

/** The live seat map's server-sent events by name. */
export interface LiveMessages {
  /** `seats`: the bits of helpers/seat-bits.ts, in base64. */
  snapshot: { seats: string; places: Record<string, number>; fullBatches: string[] };
  delta: AvailabilityDelta;
}
