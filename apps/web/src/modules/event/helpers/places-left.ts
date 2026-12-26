import { SECTION_KIND } from '@kataar/shared';
import { countFree } from '@/common/helpers/availability';
import type { EventSection } from '@/common/types/event';
import type { SectionAvailability } from '@/modules/event/types/event';
import type { PlacesLeftSources } from '@/modules/event/types/helpers';

export const getPlacesLeft = (
  { id, kind }: Pick<EventSection, 'id' | 'kind'>,
  { availability, rows, hasMapFailed, live }: PlacesLeftSources,
): SectionAvailability => {
  if (!availability) {
    return { left: null, isLoading: live !== false };
  }
  if (kind === SECTION_KIND.GENERAL_ADMISSION) {
    return { left: availability.places[id] ?? null, isLoading: false };
  }
  if (!rows) {
    return { left: null, isLoading: !hasMapFailed };
  }
  return { left: countFree(availability.seats, rows), isLoading: false };
};
