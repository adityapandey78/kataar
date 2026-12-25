import { EVENTS_FOR_SHELF, MOST_OF_ORGANIZER } from '@kataar/shared';

/** What `/explore/how` says decides who stands on a shelf. When a rule changes here, that page changes on the same day. */
export interface Candidate {
  id: string;
  /** One of its dates stands for all of them. */
  seriesId: string | null;
  orgId: string;
  startsAt: Date;
  /** Sold out is of no use to anybody who is looking for something to do. */
  hasPlaces: boolean;
  /** Poster, description and address are there, so that people know what they are going to. */
  isComplete: boolean;
}

interface Shelf<T> {
  most: number;
  /** There is enough to choose from, so what is not complete stays away. Else it stands behind the others. */
  choosy: boolean;
  /** Parts of a shelf, such as its days, of which each holds only so many. */
  parts?: { of(event: T): string; most: number };
}

/** The events of a shelf, soonest first, and none at all when it would look like a mistake. */
export const onShelf = <T extends Candidate>(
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
