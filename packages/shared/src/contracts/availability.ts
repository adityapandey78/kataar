import type { SectionKind } from '../constants/event.ts';

/** For organizers. */
export interface EventAvailability {
  eventId: string;
  sections: { sectionId: string; kind: SectionKind; capacity: number; available: number }[];
}

export interface AvailabilityDelta {
  taken: number[];
  freed: number[];
  places: Record<string, number>;
  fullBatches?: string[];
}

export interface LiveMessages {
  /** `seats`: the bits of helpers/seat-bits.ts, in base64. */
  snapshot: { seats: string; places: Record<string, number>; fullBatches: string[] };
  delta: AvailabilityDelta;
}
