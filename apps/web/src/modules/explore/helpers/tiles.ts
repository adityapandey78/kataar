import { cityNamed, EVENTS_FOR_SHELF, TYPE_NAMES } from '@kataar/shared';
import type { Counts, Filters } from '@/modules/explore/types/explore';
import type { Tile } from '@/modules/explore/types/helpers';

const MAX_TILES = 8;
/** A list of two is no reason to go there. */
const MIN_EVENTS = 3;

/** Where most is on, or in one city what there is most of. By the number of events, and never by what they sell. The kinds are finer than the row at the top of the page. Only cities that we know: an organizer can type anything, and here it would stand in large letters under our name. */
export const buildTiles = (filters: Filters, { cities, types }: Counts): Tile[] => {
  const tiles =
    filters.city === null
      ? cities
          .filter(({ name }) => cityNamed(name))
          .map(({ name, events }) => ({ name, events, filters: { ...filters, city: name } }))
      : types.map(({ type, events }) => ({
          name: TYPE_NAMES[type].many,
          events,
          filters: { ...filters, type },
        }));
  const fullest = tiles
    .filter(({ events }) => events >= MIN_EVENTS)
    .toSorted((a, b) => b.events - a.events)
    .slice(0, MAX_TILES);
  return fullest.length < EVENTS_FOR_SHELF ? [] : fullest;
};
