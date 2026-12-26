import { Injectable } from '@nestjs/common';
import { and, asc, eq, exists, or, type SQL, sql } from 'drizzle-orm';
import { omit } from 'es-toolkit';
import { type OrderList, type OrderView, PERMISSION, QUERY_FLAG } from '@kataar/shared';
import { firstOrNotFound } from '@/common/db/first-or-not-found.js';
import { reference } from '@/common/db/reference.js';
import {
  bookings,
  holdBatches,
  holds,
  refunds,
  tickets,
  ticketTypes,
  user,
  venueSeats,
  venueSections,
} from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { toPage } from '@/common/db/to-page.js';
import type { Tx } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import type { OrdersQueryDto } from '@/modules/sales/dto/list-query.dto.js';
import {
  loadOrders,
  orderStatus,
  selectRefusedRefund,
} from '@/modules/sales/repositories/orders.js';
import { loadSaleSplit } from '@/modules/sales/repositories/receipts.js';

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
      const rows = await loadOrders(tx, {
        eventId,
        from: from === undefined ? undefined : new Date(from),
        to: to === undefined ? undefined : new Date(to),
        before: cursor,
        where: matchesFilters(tx, filters),
        limit: limit + 1,
      });
      const { page, nextCursor } = toPage(rows, limit);
      const orders = page.map((row) => omit(row, ['checkoutId', 'providerPaymentId', 'venue']));
      return { orders, nextCursor };
    });
  }

  get(principal: Principal, orderId: string): Promise<OrderView> {
    assertCan(principal, PERMISSION.ORDER_READ);
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const { providerPaymentId, ...order } = firstOrNotFound(
        await loadOrders(tx, { where: eq(holds.id, orderId), limit: 1 }),
        'Order',
      );
      const { checkoutId, provider } = order;
      const lines = await loadTicketLines(tx, orderId);
      if (checkoutId === null || provider === null) {
        return { ...order, lines, payment: null, refunds: [] };
      }
      return {
        ...order,
        lines,
        payment: { provider, providerPaymentId, ...(await loadSaleSplit(tx, checkoutId)) },
        refunds: await loadRefunds(tx, checkoutId),
      };
    });
  }
}

const matchesFilters = (
  tx: Tx,
  { status, refundRefused, q }: Pick<OrdersQueryDto, 'status' | 'refundRefused' | 'q'>,
): SQL | undefined => {
  const text = q?.trim();
  return and(
    status === undefined ? undefined : eq(orderStatus, status),
    refundRefused === QUERY_FLAG.TRUE ? exists(selectRefusedRefund(tx)) : undefined,
    // `position` and not `like`, so that % and _ are only themselves
    text
      ? or(
          sql`position(lower(${text}) in lower(coalesce(${user.email}, ${bookings.buyerEmail}))) > 0`,
          eq(reference, text.toUpperCase()),
        )
      : undefined,
  );
};

const loadTicketLines = (tx: Tx, holdId: string): Promise<OrderView['lines']> => {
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

const loadRefunds = (tx: Tx, checkoutId: string): Promise<OrderView['refunds']> => {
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
