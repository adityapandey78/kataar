import { and, eq, sql } from 'drizzle-orm';
import { HOLD_STATUS } from '@kataar/shared';
import { oneRow } from '@/common/db/db.js';
import { movesSince } from '@/common/db/event-moves.js';
import { isCancelled } from '@/common/db/event-times.js';
import { firstOrNotFound } from '@/common/db/first-or-not-found.js';
import { isSoldAndNotCancelled, ticketsInHold } from '@/common/db/hold-size.js';
import { bookings, events, holds } from '@/common/db/schema/index.js';
import { sumWhere } from '@/common/db/sum-where.js';
import type { Tx } from '@/common/types/db.js';
import type { BuyerRecord } from '@/modules/inventory/types/domain.js';

export const findActiveHold = async (tx: Tx, eventId: string, buyerId: string) => {
  const [active] = await tx
    .select({ holdId: holds.id, expiresAt: holds.expiresAt })
    .from(holds)
    .where(
      and(
        eq(holds.eventId, eventId),
        eq(holds.buyerId, buyerId),
        eq(holds.status, HOLD_STATUS.ACTIVE),
      ),
    );
  return active ?? null;
};

/**
 * What a buyer has done at an event so far, without the hold that is active now. `turnBeganAt`: in the waiting room, null for an
 * event without one.
 */
export const loadBuyerRecord = async (
  tx: Tx,
  eventId: string,
  buyerId: string,
  { turnBeganAt, countUnpaidSince }: { turnBeganAt: Date | null; countUnpaidSince: Date },
): Promise<BuyerRecord> => {
  return oneRow(
    await tx
      .select({
        tickets: sumWhere(ticketsInHold, isSoldAndNotCancelled),
        boughtInTurn: sql<boolean>`coalesce(bool_or(${holds.status} = 'confirmed' and ${holds.admittedAt} = ${turnBeganAt?.toISOString() ?? null}::timestamptz), false)`,
        unpaid: sql<number>`(count(*) filter (where ${holds.status} in ('released', 'expired') and ${holds.createdAt} > ${countUnpaidSince.toISOString()}::timestamptz))::int`,
      })
      .from(holds)
      .leftJoin(bookings, eq(bookings.holdId, holds.id))
      .where(and(eq(holds.eventId, eventId), eq(holds.buyerId, buyerId))),
  );
};

/** Another buyer's hold does not match, so it is "not found" rather than "forbidden": ids reveal nothing. */
export const isHoldOf = (holdId: string, buyerId: string | null) =>
  and(eq(holds.id, holdId), buyerId === null ? undefined : eq(holds.buyerId, buyerId));

/**
 * What counts at once, also for those who have their places already: Kataar has stopped its sales, or its organizer has called it off or
 * given it another date (`moveId`: the latest since the hold was placed).
 */
export const loadSalesState = async (tx: Tx, eventId: string, holdId: string) =>
  oneRow(
    await tx
      .select({
        stopped: sql<boolean>`${events.stoppedBecause} is not null`,
        cancelled: isCancelled,
        isPass: events.isPass,
        moveId: sql<string | null>`${movesSince(events.id, holdId).lastId}`,
      })
      .from(events)
      .where(eq(events.id, eventId)),
  );

export const lockHold = async (tx: Tx, holdId: string, buyerId: string | null) =>
  firstOrNotFound(
    await tx
      .select({
        eventId: holds.eventId,
        buyerId: holds.buyerId,
        status: holds.status,
        admittedAt: holds.admittedAt,
        expiresAt: holds.expiresAt,
        totalMinor: holds.totalMinor,
        bookingFeeMinor: holds.bookingFeeMinor,
        currency: holds.currency,
        seatIds: holds.seatIds,
        checkoutId: holds.checkoutId,
      })
      .from(holds)
      .where(isHoldOf(holdId, buyerId))
      .for('update'),
    'Hold',
  );
