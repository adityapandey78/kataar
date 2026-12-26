import { and, desc, eq, exists, gte, inArray, isNull, lt, ne, type SQL, sql } from 'drizzle-orm';
import { unionAll } from 'drizzle-orm/pg-core';
import { CHECKOUT_STATUS, type OrderStatus, REFUND_STATUS } from '@kataar/shared';
import { isCancelled } from '@/common/db/event-times.js';
import { reference } from '@/common/db/reference.js';
import {
  bookings,
  checkouts,
  events,
  holds,
  refunds,
  tickets,
  user,
  venues,
} from '@/common/db/schema/index.js';
import type { Tx } from '@/common/types/db.js';
import { isBoxOfficeOrder } from '@/modules/sales/repositories/receipts.js';
import type { FoundOrder, OrderSearch } from '@/modules/sales/types/repositories.js';

export const orderStatus = sql<OrderStatus>`case when ${checkouts.status} = 'refunding' then 'refunding' when ${checkouts.status} = 'refunded' then 'refunded' when ${bookings.cancelledAt} is not null then 'cancelled' else 'sold' end`;

/** When it was sold, or when money was first asked for. */
const placedAt = sql<Date>`coalesce(${bookings.createdAt}, ${checkouts.createdAt}, ${holds.createdAt})`;

/** The newest first. */
export const loadOrders = async (tx: Tx, search: OrderSearch): Promise<FoundOrder[]> => {
  const orders = selectOrderIds(tx, search);
  const rows = await tx
    .select({
      id: holds.id,
      reference,
      status: orderStatus,
      refundRefused: exists(selectRefusedRefund(tx)).mapWith(Boolean) as SQL<boolean>,
      createdAt: placedAt.mapWith(holds.createdAt),
      event: {
        id: events.id,
        name: events.name,
        startsAt: events.startsAt,
        timezone: venues.timezone,
        cancelled: isCancelled,
      },
      buyerName: sql<string | null>`coalesce(${user.name}, ${bookings.buyerName})`,
      buyerEmail: sql<string | null>`coalesce(${user.email}, ${bookings.buyerEmail})`,
      isBoxOffice: isBoxOfficeOrder.mapWith(Boolean) as SQL<boolean>,
      paidBy: bookings.paidBy,
      tickets: sql<number>`(select count(*)::int from ${tickets} where ${tickets.bookingId} = ${bookings.id})`,
      totalMinor: holds.totalMinor,
      bookingFeeMinor:
        sql<number>`coalesce(${checkouts.amountMinor} - ${holds.totalMinor}, 0)`.mapWith(Number),
      currency: holds.currency,
      provider: checkouts.provider,
      venue: venues.name,
      checkoutId: checkouts.id,
      providerPaymentId: checkouts.providerPaymentId,
    })
    .from(orders)
    .innerJoin(holds, eq(holds.id, orders.holdId))
    .innerJoin(events, eq(events.id, holds.eventId))
    .innerJoin(venues, eq(venues.id, events.venueId))
    .leftJoin(bookings, eq(bookings.holdId, holds.id))
    .leftJoin(
      checkouts,
      and(eq(checkouts.holdId, holds.id), ne(checkouts.status, CHECKOUT_STATUS.FAILED)),
    )
    .leftJoin(user, eq(user.id, holds.buyerId))
    .where(search.where)
    .orderBy(desc(orders.holdId))
    .limit(search.limit);
  return rows.map(({ buyerName, buyerEmail, isBoxOffice, paidBy, ...order }) => {
    const isBuyerKnown = buyerName !== null || buyerEmail !== null;
    return {
      ...order,
      buyer: isBuyerKnown ? { name: buyerName ?? '', email: buyerEmail } : null,
      boxOffice: isBoxOffice ? { paidBy } : null,
    };
  });
};

export const selectRefusedRefund = (tx: Tx) =>
  tx
    .select({ one: sql`1` })
    .from(refunds)
    .where(and(eq(refunds.checkoutId, checkouts.id), eq(refunds.status, REFUND_STATUS.FAILED)));

/** The holds that are orders. Each list knows its own moment (`placedAt`), so a period is cut out before anything is joined to it. */
const selectOrderIds = (tx: Tx, search: OrderSearch) => {
  const sold = selectSold(tx, search);
  const paidForNothing = selectPaidForNothing(tx, search);
  if (search.where === undefined) {
    // Each list is in order by an index, so with nothing else to match a page needs only the first of each
    void sold.orderBy(desc(bookings.holdId)).limit(search.limit);
    void paidForNothing.orderBy(desc(checkouts.holdId)).limit(search.limit);
  }
  return unionAll(sold, paidForNothing).as('orders');
};

const selectSold = (tx: Tx, { eventId, from, to, before }: OrderSearch) =>
  tx
    .select({ holdId: bookings.holdId })
    .from(bookings)
    .where(
      and(
        eventId === undefined ? undefined : eq(bookings.eventId, eventId),
        isPlacedWithin(bookings.createdAt, from, to),
        before === undefined ? undefined : lt(bookings.holdId, before),
      ),
    )
    .$dynamic();

const selectPaidForNothing = (tx: Tx, { eventId, from, to, before }: OrderSearch) =>
  tx
    .select({ holdId: checkouts.holdId })
    .from(checkouts)
    .where(
      and(
        isNull(checkouts.bookingId),
        inArray(checkouts.status, [CHECKOUT_STATUS.REFUNDING, CHECKOUT_STATUS.REFUNDED]),
        eventId === undefined
          ? undefined
          : inArray(checkouts.holdId, selectHoldsOfEvent(tx, eventId)),
        isPlacedWithin(checkouts.createdAt, from, to),
        before === undefined ? undefined : lt(checkouts.holdId, before),
      ),
    )
    .$dynamic();

const selectHoldsOfEvent = (tx: Tx, eventId: string) =>
  tx.select({ id: holds.id }).from(holds).where(eq(holds.eventId, eventId));

const isPlacedWithin = (
  placed: typeof bookings.createdAt | typeof checkouts.createdAt,
  from: Date | undefined,
  to: Date | undefined,
) => and(from && gte(placed, from), to && lt(placed, to));
