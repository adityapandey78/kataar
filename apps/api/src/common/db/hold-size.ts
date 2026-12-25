import { sql } from 'drizzle-orm';
import { bookings, holdGaItems, holds } from '@/common/db/schema/index.js';

/** How many tickets a row of `holds` is for: its seats and its standing places. */
export const ticketsInHold = sql<number>`(cardinality(${holds.seatIds}) + coalesce((select sum(${holdGaItems.quantity}) from ${holdGaItems} where ${holdGaItems.holdId} = ${holds.id}), 0))::int`;

/** A hold that was sold, joined to its booking, and not given back. */
export const isSoldAndNotCancelled = sql`${bookings.id} is not null and ${bookings.cancelledAt} is null`;
/** A hold that ran out no longer takes a place, whether or not it has been cleaned up. */
export const isActiveHold = (now: Date) =>
  sql`${holds.status} = 'active' and ${holds.expiresAt} > ${now.toISOString()}::timestamptz`;
