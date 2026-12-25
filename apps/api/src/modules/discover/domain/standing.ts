import {
  EVENTS_FOR_CHOICE,
  EVENTS_FOR_SHELF,
  EVENTS_FOR_TOOLS,
  type ListingPart,
  MOST_OF_ORGANIZER,
  SHELF_MISS,
  SHELF_NAME,
  type ShelfMiss,
  type ShelfName,
  type ShelfPlace,
} from '@kataar/shared';

interface Listed {
  id: string;
  /** Whichever of its dates stands there. */
  series: { id: string } | null;
  name: string;
  startsAt: Date;
  store: { slug: string };
}

interface Seen {
  event: Omit<Listed, 'series'> & { seriesId: string | null };
  /** Begins on the weekend that the shelf is about. */
  isOfWeekend: boolean;
  /** Went on sale lately enough for "New on Kataar". */
  isNew: boolean;
  hasPlaces: boolean;
  missing: ListingPart[];
  /** On sale where the event is. */
  eventsThere: number;
  /** As people see them right now. */
  shelves: Record<ShelfName, Listed[]>;
}

/** Where an event stands at the top of its city's page, or why it does not. By what is on the shelves (`onShelf`), so that this can never say something else than the page. */
export const placeOnShelves = ({
  event,
  isOfWeekend,
  isNew,
  hasPlaces,
  missing,
  eventsThere,
  shelves,
}: Seen): ShelfPlace | null => {
  // That somebody chose it is the best of them
  for (const name of ['picked', 'weekend', 'fresh'] as const) {
    if (
      shelves[name].some(
        ({ id, series }) => id === event.id || (series !== null && series.id === event.seriesId),
      )
    ) {
      return { shelf: name, miss: null };
    }
  }
  const shelf = shelfFor({ isOfWeekend, isNew });

  const whyNot = (): ShelfMiss => {
    const there = shelves[shelf!];
    if (eventsThere < EVENTS_FOR_TOOLS) {
      return { why: SHELF_MISS.FEW_EVENTS, events: eventsThere };
    }
    if (!hasPlaces) {
      return { why: SHELF_MISS.SOLD_OUT };
    }
    const lacks: ShelfMiss | null =
      missing.length > 0 ? { why: SHELF_MISS.MISSING, parts: missing } : null;
    // Where there is little to choose from, what is not complete may stand there too, behind the others
    if (lacks && eventsThere >= EVENTS_FOR_CHOICE) {
      return lacks;
    }
    const yours = there.filter(({ store }) => store.slug === event.store.slug);
    if (yours.length >= MOST_OF_ORGANIZER) {
      return { why: SHELF_MISS.YOURS, events: yours.map(({ id, name }) => ({ id, name })) };
    }
    if (there.length < EVENTS_FOR_SHELF) {
      return { why: SHELF_MISS.SHORT };
    }
    return (
      lacks ?? {
        why: SHELF_MISS.FULL,
        events: there.filter(({ startsAt }) => startsAt <= event.startsAt).length,
      }
    );
  };
  return shelf && { shelf, miss: whyNot() };
};

/** The next one it could reach. Nobody can do anything for "picked". An event that fits none is not told about each of them. */
const shelfFor = ({
  isOfWeekend,
  isNew,
}: Pick<Seen, 'isOfWeekend' | 'isNew'>): Exclude<ShelfName, typeof SHELF_NAME.PICKED> | null => {
  if (isOfWeekend) {
    return SHELF_NAME.WEEKEND;
  }
  return isNew ? SHELF_NAME.FRESH : null;
};
