import { and, eq, inArray, ne, or, sql } from 'drizzle-orm';
import { EVENT_STATUS } from '@kataar/shared';
import type { Tx } from '@/common/db/db.js';
import { isOver, openingAhead, stillSelling } from '@/common/db/event-times.js';
import { stands, ticketsInHold, waiting } from '@/common/db/hold-size.js';
import { bookings, capacityOf, events, holds, venues } from '@/common/db/schema/index.js';

/**
 * Places that are sold, or held at this moment, by event. An event without any is not in it.
 * It reads every hold that an event ever had: 0.15 s for one of 50,000 places (`docs/benchmarks/phase-6.5.md`), so many who ask share one count.
 */
export const takenPlaces = async (
  tx: Tx,
  eventIds: string[],
  now: Date,
): Promise<Map<string, number>> => {
  const counts = await tx
    .select({ eventId: holds.eventId, tickets: sql<number>`sum(${ticketsInHold})`.mapWith(Number) })
    .from(holds)
    .leftJoin(bookings, eq(bookings.holdId, holds.id))
    .where(sql`${inArray(holds.eventId, eventIds)} and ${or(stands, waiting(now))}`)
    .groupBy(holds.eventId);
  return new Map(counts.map(({ eventId, tickets }) => [eventId, tickets]));
};

export interface Vacancy {
  isOver: boolean;
  /** Somebody could buy right now if there were places: sales have opened, and nobody has closed or stopped them. */
  isSelling: boolean;
  hasQueue: boolean;
  free: number;
}

/** Events as somebody sees them who waits for places. A draft is not in it, nor what is not there. In the transaction of their organization. */
export const vacanciesOf = async (
  tx: Tx,
  eventIds: string[],
  now: Date,
): Promise<Map<string, Vacancy>> => {
  if (eventIds.length === 0) {
    return new Map();
  }
  const found = await tx
    .select({
      id: events.id,
      isOver: isOver(now),
      isSelling: sql<boolean>`${events.status} = 'on_sale' and ${stillSelling(now)}`,
      opens: openingAhead(now),
      hasQueue: events.waitingRoom,
      capacity: capacityOf,
    })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .where(and(inArray(events.id, eventIds), ne(events.status, EVENT_STATUS.DRAFT)));
  const taken = await takenPlaces(tx, eventIds, now);
  return new Map(
    found.map(({ id, opens, capacity, ...event }) => [
      id,
      {
        ...event,
        isSelling: event.isSelling && opens === null,
        free: capacity - (taken.get(id) ?? 0),
      },
    ]),
  );
};
