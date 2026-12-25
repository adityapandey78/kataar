import { type AvailabilityState, SECTION_KIND } from '@kataar/shared';
import { countFree } from '@/common/helpers/availability';
import type { EventSection, SeatMapRow } from '@/common/types/event';
import type { SectionAvailability } from '@/modules/event/types';

interface Known {
  availability: AvailabilityState | null;
  /** The section's own, once the seat map is here. */
  rows: SeatMapRow[] | undefined;
  mapFailed: boolean;
  /** Whether live updates arrive; null before the first answer. */
  live: boolean | null;
}

/** How many places are left in a section, and otherwise whether the number is on its way. */
export const placesLeft = (
  { id, kind }: Pick<EventSection, 'id' | 'kind'>,
  { availability, rows, mapFailed, live }: Known,
): SectionAvailability => {
  if (!availability) {
    return { left: null, coming: live !== false };
  }
  if (kind === SECTION_KIND.GENERAL_ADMISSION) {
    return { left: availability.places[id] ?? null, coming: false };
  }
  if (!rows) {
    return { left: null, coming: !mapFailed };
  }
  return { left: countFree(availability.seats, rows), coming: false };
};
