import { EVENT_STATUS, PLACES_LEFT } from '@kataar/shared';
import type { ListedEvent } from '@/common/types/event';
import type { MyShow } from '@/common/types/helpers';

const MAX_STORES = 3;
const MAX_SHOWS = 4;

export const pickStores = (shows: MyShow[]): MyShow['store'][] =>
  [...new Map(shows.map(({ store }) => [store.slug, store])).values()].slice(0, MAX_STORES);

export const pickMoreShows = (
  shows: ListedEvent[],
  ownedEventIds: ReadonlySet<string>,
): ListedEvent[] =>
  shows
    .filter(
      ({ id, status, left }) =>
        status === EVENT_STATUS.ON_SALE && left !== PLACES_LEFT.NONE && !ownedEventIds.has(id),
    )
    .slice(0, MAX_SHOWS);
