import { EVENT_STATUS, PLACES_LEFT } from '@kataar/shared';
import type { ListedEvent } from '@/common/types/event';

const MOST = 4;

/** What else a store can still sell to somebody who has these. */
export const moreShows = (shows: ListedEvent[], without: ReadonlySet<string>) =>
  shows
    .filter(
      ({ id, status, left }) =>
        status === EVENT_STATUS.ON_SALE && left !== PLACES_LEFT.NONE && !without.has(id),
    )
    .slice(0, MOST);
