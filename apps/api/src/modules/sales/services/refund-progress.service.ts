import { Injectable } from '@nestjs/common';
import {
  and,
  asc,
  eq,
  exists,
  gt,
  gte,
  isNotNull,
  isNull,
  ne,
  or,
  type SQL,
  sql,
} from 'drizzle-orm';
import {
  CHECKOUT_STATUS,
  type EventCancellation,
  passToCancelFirst,
  PERMISSION,
} from '@kataar/shared';
import { buyerIdentity } from '@/common/db/buyer-identity.js';
import { otherEventsOfSeries } from '@/common/db/events-of-series.js';
import { firstOrNotFound } from '@/common/db/first-or-not-found.js';
import { ticketsInHold } from '@/common/db/hold-size.js';
import { reference } from '@/common/db/reference.js';
import { bookings, checkouts, events, holds } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import type { Tx } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import { refusedRefund } from '@/modules/sales/services/orders.service.js';
import { notThroughKataar } from '@/modules/sales/services/receipts.js';

/** For somebody with a list of names at the box office. More are in the orders of the event. */
const LISTED = 100;

/** What cancelling an event means, before it is done, and how far it is, after. */
@Injectable()
export class RefundProgressService {
  constructor(private readonly tenantDb: TenantDb) {}

  of(principal: Principal, eventId: string): Promise<EventCancellation> {
    assertCan(principal, PERMISSION.ORDER_READ);
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const event = firstOrNotFound(
        await tx
          .select({
            id: events.id,
            seriesId: events.seriesId,
            isPass: events.isPass,
            cancelledAt: events.cancelledAt,
          })
          .from(events)
          .where(eq(events.id, eventId)),
        'Event',
      );
      const { cancelledAt, seriesId, isPass } = event;
      return {
        cancelledAt,
        people: await buyersOf(tx, eq(bookings.eventId, eventId)),
        passHolders:
          seriesId === null || isPass
            ? 0
            : await buyersOf(
                tx,
                and(
                  eq(events.seriesId, seriesId),
                  eq(events.isPass, true),
                  isNull(events.cancelledAt),
                ),
              ),
        passFirst:
          isPass || cancelledAt !== null
            ? null
            : passToCancelFirst(await otherEventsOfSeries(tx, event)),
        refunds: await refundsOf(tx, eventId, cancelledAt),
        outside: await outsideOf(tx, eventId, cancelledAt),
      };
    });
  }
}

/** Those we can write to. Whoever left no address at the box office is not among them. */
const buyersOf = async (tx: Tx, which: SQL | undefined): Promise<number> => {
  const [found] = await tx
    .select({ people: sql<number>`count(distinct ${buyerIdentity})::int` })
    .from(bookings)
    .innerJoin(holds, eq(holds.id, bookings.holdId))
    .innerJoin(events, eq(events.id, bookings.eventId))
    .where(and(which, isNull(bookings.cancelledAt)));
  return found!.people;
};

/** What was given back before the event was cancelled is another matter. */
const wasBookedAtCancellation = (cancelledAt: Date | null) =>
  cancelledAt === null
    ? isNull(bookings.cancelledAt)
    : or(isNull(bookings.cancelledAt), gte(bookings.cancelledAt, cancelledAt));

// ponytail: counts the orders of the event again on each look, every few seconds while its page is open: milliseconds for some thousands. Keep a counter when an event has a hundred thousand.
const refundsOf = async (
  tx: Tx,
  eventId: string,
  cancelledAt: Date | null,
): Promise<EventCancellation['refunds']> => {
  const isRefused = exists(refusedRefund(tx));
  // Of the payments without a booking, those that this cancellation has turned down. Others came too late for their own reasons
  const turnedDown =
    cancelledAt === null
      ? undefined
      : and(
          isNull(bookings.id),
          sql`${checkouts.status} in ('refunding', 'refunded')`,
          gt(holds.expiresAt, cancelledAt),
        );
  const [counts] = await tx
    .select({
      total: sql<number>`count(*)::int`,
      refunded: sql<number>`(count(*) filter (where ${checkouts.status} = 'refunded'))::int`,
      refused: sql<number>`(count(*) filter (where ${checkouts.status} <> 'refunded' and ${isRefused}))::int`,
    })
    .from(holds)
    .innerJoin(
      checkouts,
      and(eq(checkouts.holdId, holds.id), ne(checkouts.status, CHECKOUT_STATUS.FAILED)),
    )
    // Not by the hold: one that was confirmed for cash beside a payment nobody finished has nothing under way
    .leftJoin(bookings, eq(bookings.id, checkouts.bookingId))
    .where(
      and(
        eq(holds.eventId, eventId),
        or(and(isNotNull(bookings.id), wasBookedAtCancellation(cancelledAt)), turnedDown),
      ),
    );
  const { total, refunded, refused } = counts!;
  return { total, refunded, refused, underway: total - refunded - refused };
};

/** Only the organizer can give this money back. */
const outsideOf = async (
  tx: Tx,
  eventId: string,
  cancelledAt: Date | null,
): Promise<EventCancellation['outside']> => {
  const which = and(
    eq(bookings.eventId, eventId),
    wasBookedAtCancellation(cancelledAt),
    notThroughKataar,
  );
  const [sum] = await tx
    .select({
      count: sql<number>`count(*)::int`,
      totalMinor: sql<number>`coalesce(sum(${bookings.totalMinor}), 0)`.mapWith(Number),
      currency: sql<string | null>`min(${bookings.currency})`,
    })
    .from(bookings)
    .where(which);
  const orders = await tx
    .select({
      id: holds.id,
      reference,
      createdAt: bookings.createdAt,
      tickets: ticketsInHold,
      totalMinor: bookings.totalMinor,
    })
    .from(bookings)
    .innerJoin(holds, eq(holds.id, bookings.holdId))
    .where(which)
    .orderBy(asc(bookings.id))
    .limit(LISTED);
  return { ...sum!, orders };
};
