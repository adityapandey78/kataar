import {
  EVENTS_FOR_CHOICE,
  EVENTS_FOR_SHELF,
  EVENTS_FOR_TOOLS,
  MOST_OF_ORGANIZER,
  SHELF_MISS,
  SHELF_NAME,
  type ShelfMiss,
  type ShelfName,
  type ShelfPlace,
} from '@kataar/shared';
import type { EventOnExplore, ShelvedEvent } from '@/modules/discover/types/domain.js';

/** That somebody chose it is the best of them. */
const BEST_SHELF_FIRST = [SHELF_NAME.PICKED, SHELF_NAME.WEEKEND, SHELF_NAME.FRESH] as const;

/** On which shelf at the top of its city's page an event stands, or why it does not. By what is on the shelves (`selectForShelf`), so that this can never say something else than the page. */
export const explainShelfPlace = (facts: EventOnExplore): ShelfPlace | null => {
  const shownOn = BEST_SHELF_FIRST.find((name) => isOnShelf(facts.event, facts.shelves[name]));
  if (shownOn) {
    return { shelf: shownOn, miss: null };
  }
  const shelf = findReachableShelf(facts);
  return shelf && { shelf, miss: explainMiss(facts, facts.shelves[shelf]) };
};

const isOnShelf = (event: EventOnExplore['event'], shelf: ShelvedEvent[]): boolean =>
  shelf.some(
    ({ id, series }) => id === event.id || (series !== null && series.id === event.seriesId),
  );

/** The next one it could reach. Nobody can do anything for "picked". An event that fits none is not told about each of them. */
const findReachableShelf = ({
  isOfWeekend,
  isNew,
}: EventOnExplore): Exclude<ShelfName, typeof SHELF_NAME.PICKED> | null => {
  if (isOfWeekend) {
    return SHELF_NAME.WEEKEND;
  }
  return isNew ? SHELF_NAME.FRESH : null;
};

const explainMiss = (
  { event, hasPlaces, missing, eventsInCity }: EventOnExplore,
  shelf: ShelvedEvent[],
): ShelfMiss => {
  if (eventsInCity < EVENTS_FOR_TOOLS) {
    return { why: SHELF_MISS.FEW_EVENTS, events: eventsInCity };
  }
  if (!hasPlaces) {
    return { why: SHELF_MISS.SOLD_OUT };
  }
  const isIncomplete = missing.length > 0;
  const mustBeComplete = eventsInCity >= EVENTS_FOR_CHOICE;
  if (isIncomplete && mustBeComplete) {
    return { why: SHELF_MISS.MISSING, parts: missing };
  }
  const ofSameStore = shelf.filter(({ store }) => store.slug === event.store.slug);
  if (ofSameStore.length >= MOST_OF_ORGANIZER) {
    return { why: SHELF_MISS.YOURS, events: ofSameStore.map(({ id, name }) => ({ id, name })) };
  }
  if (shelf.length < EVENTS_FOR_SHELF) {
    return { why: SHELF_MISS.SHORT };
  }
  // It may stand there, but behind all that are complete
  if (isIncomplete) {
    return { why: SHELF_MISS.MISSING, parts: missing };
  }
  const startEarlier = shelf.filter(({ startsAt }) => startsAt <= event.startsAt);
  return { why: SHELF_MISS.FULL, events: startEarlier.length };
};
