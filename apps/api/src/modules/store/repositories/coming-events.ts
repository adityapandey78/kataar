import { and, asc, eq, not, type SQL, sql } from 'drizzle-orm';
import { isCancelled, isOver, openingAhead, publicStatus } from '@/common/db/event-times.js';
import { cheapestNow, nextTicketsAt } from '@/common/db/on-sale-now.js';
import { capacityOf, events, posterOf, ticketTypes, venues } from '@/common/db/schema/index.js';
import type { Tx } from '@/common/types/db.js';
import { isPublished } from '@/modules/store/repositories/event-page.js';

/** Before the dates of a series are made one. */
const MAX_DATES = 600;

/** What is published and not over, by when it starts. */
export const findComingEvents = (tx: Tx, where: SQL | undefined, now: Date) =>
  tx
    .select({
      id: events.id,
      seriesId: events.seriesId,
      isPass: events.isPass,
      name: events.name,
      poster: posterOf(events),
      startsAt: events.startsAt,
      endsAt: events.endsAt,
      day: sql<string>`to_char(${events.startsAt} at time zone ${venues.timezone}, 'YYYY-MM-DD')`,
      status: publicStatus(now),
      cancelled: isCancelled,
      category: events.category,
      type: events.type,
      level: events.level,
      minAge: events.minAge,
      salesOpenAt: openingAhead(now),
      nextTicketsAt: nextTicketsAt(now),
      venue: { name: venues.name, city: venues.city, timezone: venues.timezone },
      // One currency per event, so its smallest is simply its currency
      cheapest: {
        priceMinor: cheapestNow(now),
        currency: sql<string>`min(${ticketTypes.currency})`,
      },
      capacity: capacityOf,
    })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .innerJoin(ticketTypes, eq(ticketTypes.eventId, events.id))
    .where(and(isPublished, where, not(isOver(now))))
    .groupBy(events.id, venues.id)
    .orderBy(asc(events.startsAt), asc(events.id))
    .limit(MAX_DATES);
