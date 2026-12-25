import { EVENTS_FOR_SHELF, MOST_OF_ORGANIZER } from '@kataar/shared';
import type { Candidate, Shelf } from '@/modules/discover/types/domain.js';

/** The events of a shelf, soonest first, and none at all when it would look like a mistake. */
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

/** What an event has in common with others on the shelf, and how many of each may stand there. */
const groupsOf = <T extends Candidate>(event: T, { parts }: Shelf<T>) => [
  { key: `series:${event.seriesId ?? event.id}`, maxEvents: 1 },
  { key: `organizer:${event.orgId}`, maxEvents: MOST_OF_ORGANIZER },
  ...(parts ? [{ key: `part:${parts.partOf(event)}`, maxEvents: parts.maxEvents }] : []),
];

const bySoonest = (a: Candidate, b: Candidate) =>
  a.startsAt.getTime() - b.startsAt.getTime() || (a.id < b.id ? -1 : 1);
