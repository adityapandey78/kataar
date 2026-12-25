import { EVENTS_FOR_SHELF, MOST_OF_ORGANIZER } from '@kataar/shared';
import type { Candidate, Shelf } from '@/modules/discover/types/domain.js';

/** The events of a shelf, soonest first, and none at all when it would look like a mistake. */
export const selectForShelf = <T extends Candidate>(
  events: T[],
  { most, choosy, parts }: Shelf<T>,
): T[] => {
  const taken = new Map<string, number>();
  const hasRoom = (key: string, room: number) => (taken.get(key) ?? 0) < room;
  const take = (key: string) => taken.set(key, (taken.get(key) ?? 0) + 1);
  const chosen: T[] = [];
  const inOrder = events
    .filter(({ hasPlaces, isComplete }) => hasPlaces && (isComplete || !choosy))
    .toSorted((a, b) => Number(b.isComplete) - Number(a.isComplete) || soonest(a, b));
  for (const event of inOrder) {
    const part = parts && `part:${parts.of(event)}`;
    const series = `series:${event.seriesId ?? event.id}`;
    if (
      chosen.length === most ||
      !hasRoom(series, 1) ||
      !hasRoom(event.orgId, MOST_OF_ORGANIZER) ||
      (part && !hasRoom(part, parts.most))
    ) {
      continue;
    }
    take(series);
    take(event.orgId);
    if (part) {
      take(part);
    }
    chosen.push(event);
  }
  return chosen.length < EVENTS_FOR_SHELF ? [] : chosen.toSorted(soonest);
};

const soonest = (a: Candidate, b: Candidate) =>
  a.startsAt.getTime() - b.startsAt.getTime() || (a.id < b.id ? -1 : 1);
