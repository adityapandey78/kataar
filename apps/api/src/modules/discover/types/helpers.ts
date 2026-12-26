import type { DiscoveredEvent, OtherDates, PlacesLeft, Visit } from '@kataar/shared';
import type { MediaStorage } from '@/common/storage/media-storage.js';

export type CardRow = Omit<DiscoveredEvent, 'poster' | 'level' | 'left' | 'series'> &
  Pick<Visit, 'level'> & { poster: Parameters<MediaStorage['toPicture']>[0] };

/** What a card says that is counted apart, and not read with the event. */
export interface CardAvailability {
  left: PlacesLeft;
  series: OtherDates | null;
  /** Of all its dates to come, 'YYYY-MM-DD'. Empty for one that is no series. */
  days: string[];
}
