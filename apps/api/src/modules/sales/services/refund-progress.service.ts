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
import { selectRefusedRefund } from '@/modules/sales/repositories/orders.js';
import { isPaidOutsideKataar } from '@/modules/sales/repositories/receipts.js';

/** For somebody with a list of names at the box office. More are in the orders of the event. */
const MOST_LISTED = 100;

/** What cancelling an event means, before it is done, and how far it is, after. */
@Injectable()
export class RefundProgressService {
  constructor(private readonly tenantDb: TenantDb) {}

  loadProgress(principal: Principal, eventId: string): Promise<EventCancellation> {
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
      const isDateOfSeries = seriesId !== null && !isPass;
      const isStillToCancel = cancelledAt === null && !isPass;
      return {
        cancelledAt,
        people: await countBuyers(tx, eq(bookings.eventId, eventId)),
        passHolders: isDateOfSeries ? await countPassHolders(tx, seriesId) : 0,
        passFirst: isStillToCancel ? passToCancelFirst(await otherEventsOfSeries(tx, event)) : null,
        refunds: await loadRefunds(tx, eventId, cancelledAt),
        outside: await loadPaidOutside(tx, eventId, cancelledAt),
      };
    });
  }
}

const countPassHolders = (tx: Tx, seriesId: string): Promise<number> =>
  countBuyers(
    tx,
    and(eq(events.seriesId, seriesId), eq(events.isPass, true), isNull(events.cancelledAt)),
  );

/** Those we can write to. Whoever left no address at the box office is not among them. */
const countBuyers = async (tx: Tx, condition: SQL | undefined): Promise<number> => {
  const [counted] = await tx
    .select({ people: sql<number>`count(distinct ${buyerIdentity})::int` })
    .from(bookings)
    .innerJoin(holds, eq(holds.id, bookings.holdId))
    .innerJoin(events, eq(events.id, bookings.eventId))
    .where(and(condition, isNull(bookings.cancelledAt)));
  return counted!.people;
};

/** What was given back before the event was cancelled is another matter. */
const wasBookedAtCancellation = (cancelledAt: Date | null) =>
  cancelledAt === null
    ? isNull(bookings.cancelledAt)
    : or(isNull(bookings.cancelledAt), gte(bookings.cancelledAt, cancelledAt));

// ponytail: counts the orders of the event again on each look, every few seconds while its page is open: milliseconds for some thousands. Keep a counter when an event has a hundred thousand.
const loadRefunds = async (
  tx: Tx,
  eventId: string,
  cancelledAt: Date | null,
): Promise<EventCancellation['refunds']> => {
  const isRefused = exists(selectRefusedRefund(tx));
  // Of the payments without a booking, those that this cancellation has turned down. Others came too late for their own reasons
  const isTurnedDown =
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
        or(and(isNotNull(bookings.id), wasBookedAtCancellation(cancelledAt)), isTurnedDown),
      ),
    );
  const { total, refunded, refused } = counts!;
  return { total, refunded, refused, underway: total - refunded - refused };
};

/** Only the organizer can give this money back. */
const loadPaidOutside = async (
  tx: Tx,
  eventId: string,
  cancelledAt: Date | null,
): Promise<EventCancellation['outside']> => {
  const isPaidOutside = and(
    eq(bookings.eventId, eventId),
    wasBookedAtCancellation(cancelledAt),
    isPaidOutsideKataar,
  );
  const [total] = await tx
    .select({
      count: sql<number>`count(*)::int`,
      totalMinor: sql<number>`coalesce(sum(${bookings.totalMinor}), 0)`.mapWith(Number),
      currency: sql<string | null>`min(${bookings.currency})`,
    })
    .from(bookings)
    .where(isPaidOutside);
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
    .where(isPaidOutside)
    .orderBy(asc(bookings.id))
    .limit(MOST_LISTED);
  return { ...total!, orders };
};
