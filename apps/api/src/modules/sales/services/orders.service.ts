import { Injectable, NotFoundException } from '@nestjs/common';
import {
  and,
  asc,
  desc,
  eq,
  exists,
  gte,
  inArray,
  isNull,
  lt,
  ne,
  or,
  type SQL,
  sql,
} from 'drizzle-orm';
import { unionAll } from 'drizzle-orm/pg-core';
import {
  CHECKOUT_STATUS,
  type OrderList,
  type OrderRow,
  type OrderStatus,
  type OrderView,
  PERMISSION,
  QUERY_FLAG,
  REFUND_STATUS,
} from '@kataar/shared';
import type { Tx } from '@/common/db/db.js';
import { isCancelled } from '@/common/db/event-times.js';
import { reference } from '@/common/db/reference.js';
import {
  bookings,
  checkouts,
  events,
  holdBatches,
  holds,
  refunds,
  tickets,
  ticketTypes,
  user,
  venues,
  venueSeats,
  venueSections,
} from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import type { OrdersQueryDto } from '@/modules/sales/dto/list-query.dto.js';
import { atBoxOffice, saleSplit } from '@/modules/sales/services/receipts.js';

const status = sql<OrderStatus>`case when ${checkouts.status} = 'refunding' then 'refunding' when ${checkouts.status} = 'refunded' then 'refunded' when ${bookings.cancelledAt} is not null then 'cancelled' else 'sold' end`;

/** When it was sold, or when money was first asked for. */
const placedAt = sql<Date>`coalesce(${bookings.createdAt}, ${checkouts.createdAt}, ${holds.createdAt})`;

/** An order is a hold that was sold, or one that took money. Holds that ran out are not. Its id is the hold's. */
@Injectable()
export class OrdersService {
  constructor(private readonly tenantDb: TenantDb) {}

  list(
    principal: Principal,
    { limit, cursor, eventId, from, to, ...filters }: OrdersQueryDto,
  ): Promise<OrderList> {
    assertCan(principal, PERMISSION.ORDER_READ);
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      // One more than asked for, to know whether there is a next page
      const period = {
        from: from === undefined ? undefined : new Date(from),
        to: to === undefined ? undefined : new Date(to),
      };
      const rows = await orderRows(tx, {
        eventId,
        ...period,
        before: cursor,
        where: matching(tx, filters),
        limit: limit + 1,
      });
      const orders = rows
        .slice(0, limit)
        .map(
          ({ checkoutId: _checkoutId, providerPaymentId: _paymentId, venue: _venue, ...order }) =>
            order,
        );
      return { orders, nextCursor: rows.length > limit ? (orders.at(-1)?.id ?? null) : null };
    });
  }

  get(principal: Principal, orderId: string): Promise<OrderView> {
    assertCan(principal, PERMISSION.ORDER_READ);
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const [found] = await orderRows(tx, { where: eq(holds.id, orderId), limit: 1 });
      if (!found) {
        throw new NotFoundException('Order not found');
      }
      const { providerPaymentId, ...order } = found;
      const { checkoutId, provider } = order;
      return {
        ...order,
        lines: await ticketLines(tx, orderId),
        payment:
          checkoutId === null || provider === null
            ? null
            : { provider, providerPaymentId, ...(await saleSplit(tx, checkoutId)) },
        refunds: checkoutId === null ? [] : await refundsOf(tx, checkoutId),
      };
    });
  }
}

export type FoundOrder = OrderRow &
  Pick<OrderView, 'checkoutId' | 'venue'> & { providerPaymentId: string | null };

interface Wanted {
  eventId?: string | undefined;
  /** Placed at this moment or later. */
  from?: Date | undefined;
  /** Placed before this moment. */
  to?: Date | undefined;
  /** Only orders older than this one. */
  before?: string | undefined;
  /** Anything else, about the order and what belongs to it. */
  where?: SQL | undefined;
  limit: number;
}

export const orderRows = async (
  tx: Tx,
  { eventId, from, to, before, where, limit }: Wanted,
): Promise<FoundOrder[]> => {
  /** Each list knows its own moment (`placedAt`), so a period is cut out before anything is joined to it. */
  const during = (placed: typeof bookings.createdAt | typeof checkouts.createdAt) =>
    and(from && gte(placed, from), to && lt(placed, to));
  const sold = tx
    .select({ holdId: bookings.holdId })
    .from(bookings)
    .where(
      and(
        eventId === undefined ? undefined : eq(bookings.eventId, eventId),
        during(bookings.createdAt),
        before === undefined ? undefined : lt(bookings.holdId, before),
      ),
    )
    .$dynamic();
  const paidForNothing = tx
    .select({ holdId: checkouts.holdId })
    .from(checkouts)
    .where(
      and(
        isNull(checkouts.bookingId),
        inArray(checkouts.status, [CHECKOUT_STATUS.REFUNDING, CHECKOUT_STATUS.REFUNDED]),
        eventId === undefined
          ? undefined
          : inArray(
              checkouts.holdId,
              tx.select({ id: holds.id }).from(holds).where(eq(holds.eventId, eventId)),
            ),
        during(checkouts.createdAt),
        before === undefined ? undefined : lt(checkouts.holdId, before),
      ),
    )
    .$dynamic();
  if (where === undefined) {
    // Each list is in order by an index, so with nothing else to match a page needs only the first of each
    void sold.orderBy(desc(bookings.holdId)).limit(limit);
    void paidForNothing.orderBy(desc(checkouts.holdId)).limit(limit);
  }
  const orders = unionAll(sold, paidForNothing).as('orders');
  const rows = await tx
    .select({
      id: holds.id,
      reference,
      status,
      refundRefused: exists(refusedRefund(tx)).mapWith(Boolean) as SQL<boolean>,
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
      isBoxOffice: atBoxOffice.mapWith(Boolean) as SQL<boolean>,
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
    .where(where)
    .orderBy(desc(orders.holdId))
    .limit(limit);
  return rows.map(({ buyerName, buyerEmail, isBoxOffice, paidBy, ...order }) => ({
    ...order,
    buyer:
      buyerName === null && buyerEmail === null
        ? null
        : { name: buyerName ?? '', email: buyerEmail },
    boxOffice: isBoxOffice ? { paidBy } : null,
  }));
};

export const refusedRefund = (tx: Tx) =>
  tx
    .select({ one: sql`1` })
    .from(refunds)
    .where(and(eq(refunds.checkoutId, checkouts.id), eq(refunds.status, REFUND_STATUS.FAILED)));

const matching = (
  tx: Tx,
  { status: wanted, refundRefused, q }: Pick<OrdersQueryDto, 'status' | 'refundRefused' | 'q'>,
): SQL | undefined => {
  const text = q?.trim();
  return and(
    wanted === undefined ? undefined : eq(status, wanted),
    refundRefused === QUERY_FLAG.TRUE ? exists(refusedRefund(tx)) : undefined,
    // `position` and not `like`, so that % and _ are only themselves
    text
      ? or(
          sql`position(lower(${text}) in lower(coalesce(${user.email}, ${bookings.buyerEmail}))) > 0`,
          eq(reference, text.toUpperCase()),
        )
      : undefined,
  );
};

const ticketLines = (tx: Tx, holdId: string): Promise<OrderView['lines']> => {
  return tx
    .select({
      id: tickets.id,
      section: venueSections.name,
      seat: { row: venueSeats.rowLabel, number: venueSeats.seatNumber },
      ticketType: ticketTypes.name,
      // What was given away cost nothing. The version before this one writes no price on the ticket: what its hold had of a batch was kept with the hold,
      // and without batches a type has one price
      priceMinor:
        sql<number>`case when ${bookings.paidBy} = 'free' then 0 else coalesce(${tickets.priceMinor}, ${holdBatches.priceMinor}, ${ticketTypes.priceMinor}) end`.mapWith(
          Number,
        ),
      cancelled: sql<boolean>`${tickets.cancelledAt} is not null`,
    })
    .from(bookings)
    .innerJoin(tickets, eq(tickets.bookingId, bookings.id))
    .innerJoin(ticketTypes, eq(ticketTypes.id, tickets.ticketTypeId))
    .leftJoin(
      holdBatches,
      and(
        eq(holdBatches.holdId, bookings.holdId),
        eq(holdBatches.ticketTypeId, tickets.ticketTypeId),
      ),
    )
    .innerJoin(venueSections, eq(venueSections.id, tickets.sectionId))
    .leftJoin(venueSeats, eq(venueSeats.id, tickets.seatId))
    .where(eq(bookings.holdId, holdId))
    .orderBy(
      asc(venueSections.id),
      asc(venueSeats.rowLabel),
      asc(venueSeats.seatNumber),
      asc(tickets.id),
    );
};

const refundsOf = (tx: Tx, checkoutId: string): Promise<OrderView['refunds']> => {
  return tx
    .select({
      id: refunds.id,
      reason: refunds.reason,
      status: refunds.status,
      amountMinor: refunds.amountMinor,
      currency: refunds.currency,
      providerRefundId: refunds.providerRefundId,
      createdAt: refunds.createdAt,
      updatedAt: refunds.updatedAt,
    })
    .from(refunds)
    .where(eq(refunds.checkoutId, checkoutId))
    .orderBy(asc(refunds.id));
};
