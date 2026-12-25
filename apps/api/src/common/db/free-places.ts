import { eq, inArray, or, sql } from 'drizzle-orm';
import type { Tx } from '@/common/db/db.js';
import { eventEnd, moment, openingAhead, stillSelling } from '@/common/db/event-times.js';
import { stands, ticketsInHold, waiting } from '@/common/db/hold-size.js';
import { bookings, capacityOf, events, holds, venues } from '@/common/db/schema/index.js';

/** Places that are sold, or held at this moment, by event. An event without any is not in it. */
export async function takenPlaces(tx: Tx, eventIds: string[], now: Date): Promise<Map<string, number>> {
  const counts = await tx
    .select({ eventId: holds.eventId, tickets: sql<number>`sum(${ticketsInHold})`.mapWith(Number) })
    .from(holds)
    .leftJoin(bookings, eq(bookings.holdId, holds.id))
    .where(sql`${inArray(holds.eventId, eventIds)} and ${or(stands, waiting(now))}`)
    .groupBy(holds.eventId);
  return new Map(counts.map(({ eventId, tickets }) => [eventId, tickets]));
}

export interface House {
  isOver: boolean;
  /** Somebody could buy right now if there were places: sales have opened, and nobody has closed or stopped them. */
  isSelling: boolean;
  hasQueue: boolean;
  free: number;
}

/** An event as somebody sees it who waits for places. Null for a draft, and for what is not there. In the transaction of its organization. */
export async function houseOf(tx: Tx, eventId: string, now: Date): Promise<House | null> {
  const [event] = await tx
    .select({
      status: events.status,
      isOver: sql<boolean>`${eventEnd} <= ${moment(now)}`,
      isSelling: sql<boolean>`${events.status} = 'on_sale' and ${stillSelling(now)}`,
      opens: openingAhead(now),
      hasQueue: events.waitingRoom,
      capacity: capacityOf,
    })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .where(eq(events.id, eventId));
  if (!event || event.status === 'draft') return null;
  const taken = (await takenPlaces(tx, [eventId], now)).get(eventId) ?? 0;
  return { isOver: event.isOver, isSelling: event.isSelling && event.opens === null, hasQueue: event.hasQueue, free: event.capacity - taken };
}
