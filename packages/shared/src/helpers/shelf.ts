import {
  EVENTS_FOR_CHOICE,
  EVENTS_FOR_SHELF,
  MOST_OF_CITY,
  MOST_OF_ORGANIZER,
  SHELF_NAME,
} from '../constants/explore.ts';
import { ELSEWHERE } from '../constants/shelves.ts';
import { cityNamed } from './cities.ts';
import { indiaDay } from './india-days.ts';
import type { ShelvesOf } from '../contracts/discover.ts';
import type {
  Candidate,
  Shelf,
  ShelfCandidate,
  ShelfToFill,
  ShelvesToFill,
  ShelvesToCompose,
} from '../types/explore.ts';

const MAX_OF_DAY = 4;
const MAX_POSTERS = 5;
/** In a list without posters. */
const MAX_LINES = 6;

/** What a person has chosen comes first, then what there is little of. The others in the order of the page. `/explore/how` promises this order. */
export const fillShelves = <T extends ShelfCandidate>({
  total,
  isAllOfIndia,
  candidates,
}: ShelvesToFill<T>) => {
  const ofShelf = Map.groupBy(candidates, ({ shelf }) => shelf);
  const perDay = { partOf: startDay, maxEvents: MAX_OF_DAY };
  const perCity = { partOf: cityOf, maxEvents: MOST_OF_CITY };
  const parts = isAllOfIndia ? [perCity] : [];
  const requireComplete = total >= EVENTS_FOR_CHOICE;
  const shelf = (name: ShelfCandidate['shelf'], maxEvents: number) => ({
    events: ofShelf.get(name) ?? [],
    maxEvents,
    requireComplete,
    parts,
  });
  return fillInTurn({
    picked: { ...shelf(SHELF_NAME.PICKED, MAX_POSTERS), requireComplete: false },
    forChildren: shelf(SHELF_NAME.FOR_CHILDREN, MAX_POSTERS),
    weekend: { ...shelf(SHELF_NAME.WEEKEND, 2 * MAX_OF_DAY), parts: [...parts, perDay] },
    affordable: shelf(SHELF_NAME.AFFORDABLE, MAX_LINES),
    nextWeekend: { ...shelf(SHELF_NAME.NEXT_WEEKEND, MAX_LINES), parts: [...parts, perDay] },
    fresh: shelf(SHELF_NAME.FRESH, MAX_POSTERS),
    festivals: shelf(SHELF_NAME.FESTIVALS, MAX_LINES),
    outdoors: shelf(SHELF_NAME.OUTDOORS, MAX_POSTERS),
    inLanguage: shelf(SHELF_NAME.IN_LANGUAGE, MAX_LINES),
    elsewhere: { ...shelf(ELSEWHERE, MAX_POSTERS), requireComplete: false, parts: [perCity] },
  });
};

/** In the order they are given. What stands on one, the later ones pass over, so that nobody scrolls past the same event again and again. */
export const fillInTurn = <Name extends string, T extends Candidate>(
  shelves: Record<Name, ShelfToFill<T>>,
): Record<Name, T[]> => {
  const taken = new Set<string>();
  const filled = {} as Record<Name, T[]>;
  for (const name of Object.keys(shelves) as Name[]) {
    const { events, ...shelf } = shelves[name];
    filled[name] = selectForShelf(
      events.filter((event) => !taken.has(seriesOrEventId(event))),
      shelf,
    );
    filled[name].forEach((event) => taken.add(seriesOrEventId(event)));
  }
  return filled;
};

/** None at all when the shelf would look like a mistake. */
export const selectForShelf = <T extends Candidate>(events: T[], shelf: Shelf<T>): T[] => {
  const bestFirst = events
    .filter(({ hasPlaces, isComplete }) => hasPlaces && (isComplete || !shelf.requireComplete))
    .toSorted((a, b) => Number(b.isComplete) - Number(a.isComplete) || bySoonest(a, b));

  const chosen: T[] = [];
  const taken = new Map<string, number>();
  for (const event of bestFirst) {
    const groups = groupsOf(event, shelf);
    const hasRoom = groups.every(({ key, maxEvents }) => (taken.get(key) ?? 0) < maxEvents);
    if (hasRoom && chosen.length < shelf.maxEvents) {
      chosen.push(event);
      groups.forEach(({ key }) => taken.set(key, (taken.get(key) ?? 0) + 1));
    }
  }
  return chosen.length < EVENTS_FOR_SHELF ? [] : chosen.toSorted(bySoonest);
};

const groupsOf = <T extends Candidate>(event: T, { parts = [] }: Shelf<T>) => [
  { key: `series:${seriesOrEventId(event)}`, maxEvents: 1 },
  { key: `organizer:${event.orgId}`, maxEvents: MOST_OF_ORGANIZER },
  ...parts.map(({ partOf, maxEvents }, i) => ({ key: `part ${i}:${partOf(event)}`, maxEvents })),
];

const seriesOrEventId = ({ id, seriesId }: Pick<Candidate, 'id' | 'seriesId'>) => seriesId ?? id;

const bySoonest = (a: Candidate, b: Candidate) =>
  a.startsAt.getTime() - b.startsAt.getTime() || (a.id < b.id ? -1 : 1);

export const startDay = ({ startsAt }: Pick<Candidate, 'startsAt'>): string => indiaDay(startsAt);

const cityOf = ({ venue: { city } }: Pick<ShelfCandidate, 'venue'>): string =>
  cityNamed(city ?? '')?.name ?? city ?? '';

/** `toCards` adds what a card says and no rule asks for. */
export const composeShelves = <T extends ShelfCandidate, Card>({
  language,
  weekendTotal,
  toCards,
  ...toFill
}: ShelvesToCompose<T, Card>): ShelvesOf<Card> => {
  const { weekend, inLanguage, ...lists } = fillShelves(toFill);
  const days = [...Map.groupBy(weekend, startDay)];
  return {
    weekend:
      days.length === 0
        ? null
        : {
            days: days.map(([day, events]) => ({ day, events: toCards(events) })),
            events: weekendTotal,
          },
    picked: toCards(lists.picked),
    affordable: toCards(lists.affordable),
    forChildren: toCards(lists.forChildren),
    nextWeekend: toCards(lists.nextWeekend),
    fresh: toCards(lists.fresh),
    festivals: toCards(lists.festivals),
    outdoors: toCards(lists.outdoors),
    inLanguage:
      language === null || inLanguage.length === 0
        ? null
        : { language, events: toCards(inLanguage) },
    elsewhere: toCards(lists.elsewhere),
  };
};
