import type { DiscoveredEvent, OtherDates, PlacesLeft, Visit } from '@kataar/shared';
import type { MediaStorage } from '@/common/storage/media-storage.js';

export type Row = Omit<DiscoveredEvent, 'poster' | 'level' | 'left' | 'series'> &
  Pick<Visit, 'level'> & { poster: Parameters<MediaStorage['picture']>[0] };

/** What is counted for a card, and not read with it. */
export interface Counted {
  left: PlacesLeft;
  series: OtherDates | null;
  /** Of all its dates to come, 'YYYY-MM-DD'. Empty for one that is no series. */
  days: string[];
}
