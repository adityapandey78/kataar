import { type SQL, sql } from 'drizzle-orm';
import type { PublicEventStatus } from '@kataar/shared';
import { events } from '@/common/db/schema/index.js';

export const toTimestamptz = (at: Date): SQL => sql`${at.toISOString()}::timestamptz`;

/** `endOf` of the shared helpers, as a query asks it. */
export const eventEnd = sql`coalesce(${events.endsAt}, ${events.startsAt})`;
/** At its end and not after it. `not(isOver(now))` for what is still to come or runs. */
export const isOver = (now: Date) => sql<boolean>`${eventEnd} <= ${toTimestamptz(now)}`;
/** The same for `salesEndOf`. `events_selling_idx` is by exactly this. */
const salesEnd = sql`coalesce(${events.salesEndAt}, ${events.startsAt})`;

/** Buyers can still buy online, or soon will. */
export const stillSelling = (now: Date): SQL => sql`${salesEnd} > ${toTimestamptz(now)}`;

/** To a buyer, sales are closed once they have ended. Only for what is published. */
export const publicStatus = (now: Date) =>
  sql<PublicEventStatus>`case when ${stillSelling(now)} then ${events.status} else 'closed' end`;

/** Its organizer has called it off. */
export const isCancelled = sql<boolean>`${events.cancelledAt} is not null`;

/** When an event's sales open, or null once they have: so buyers' pages need no clock to tell the two apart. */
export const openingAhead = (now: Date) =>
  sql<Date | null>`case when ${events.salesOpenAt} > ${toTimestamptz(now)} then ${events.salesOpenAt} end`.mapWith(
    events.salesOpenAt,
  );
