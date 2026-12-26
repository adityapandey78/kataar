import { Injectable } from '@nestjs/common';
import { and, eq, gte, lt, sql } from 'drizzle-orm';
import { pick } from 'es-toolkit';
import { PERMISSION, type Receipt, type SalesDay, type SalesReport } from '@kataar/shared';
import { ticketsInHold } from '@/common/db/hold-size.js';
import { bookings, holds } from '@/common/db/schema/index.js';
import { sumWhere } from '@/common/db/sum-where.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import type { Tx } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import { addUp } from '@/modules/sales/domain/add-up.js';
import { periodOf } from '@/modules/sales/domain/period.js';
import type { ReportQueryDto } from '@/modules/sales/dto/report-query.dto.js';
import {
  loadReceiptsByDay,
  reportDay,
  loadShows,
  isSoldOutsideKataar,
} from '@/modules/sales/repositories/receipts.js';
import type { Period } from '@/modules/sales/types/domain.js';
import type { SalesFigures, DailySales } from '@/modules/sales/types/services.js';

const NOTHING: SalesFigures = {
  tickets: 0,
  refundedTickets: 0,
  outsideMinor: 0,
  salesMinor: 0,
  refundedMinor: 0,
  feeMinor: 0,
  gstMinor: 0,
  yoursMinor: 0,
};

/** How sales went in a period. */
@Injectable()
export class ReportsService {
  constructor(private readonly tenantDb: TenantDb) {}

  loadSalesReport(
    principal: Principal,
    { from, to, eventId }: ReportQueryDto,
  ): Promise<SalesReport> {
    assertCan(principal, PERMISSION.ORDER_READ);
    const period = periodOf({ from, to });
    return this.tenantDb.forReport(principal.orgId, async (tx) => {
      const booked = await loadBookedByDay(tx, period, eventId);
      const paid = await loadReceiptsByDay(tx, period, eventId);
      const sales: DailySales[] = [
        ...booked.map((day) => ({ ...NOTHING, ...day })),
        ...paid.map((day) => ({ ...NOTHING, ...day })),
      ];
      const { tickets, refundedTickets } = addUp(NOTHING, sales);
      return {
        everSold: sales.length > 0 || (await hasEverSold(tx)),
        tickets,
        refundedTickets,
        totals: totalsByCurrency(sales),
        days: totalsByDay(sales),
        shows: await loadTotalsByShow(tx, sales),
      };
    });
  }
}

const RECEIPT_KEYS = [
  'currency',
  'salesMinor',
  'refundedMinor',
  'feeMinor',
  'gstMinor',
  'yoursMinor',
] as const satisfies (keyof Receipt)[];

const totalsByCurrency = (sales: DailySales[]): SalesReport['totals'] =>
  mergeBy(sales, ({ currency }) => currency)
    .filter(
      ({ salesMinor, refundedMinor, outsideMinor }) =>
        salesMinor > 0 || refundedMinor > 0 || outsideMinor > 0,
    )
    .map((total) => pick(total, [...RECEIPT_KEYS, 'outsideMinor']))
    .toSorted((a, b) => a.currency.localeCompare(b.currency));

const totalsByDay = (sales: DailySales[]): SalesDay[] =>
  mergeBy(sales, ({ day, currency }) => `${day} ${currency}`)
    .filter(hasSalesOrRefunds)
    .map((total) => pick(total, ['day', 'currency', 'tickets', 'salesMinor', 'refundedMinor']))
    .toSorted((a, b) => a.day.localeCompare(b.day));

const loadTotalsByShow = async (tx: Tx, sales: DailySales[]): Promise<SalesReport['shows']> => {
  const totals = mergeBy(sales, ({ eventId, currency }) => `${eventId} ${currency}`).filter(
    hasSalesOrRefunds,
  );
  const shows = await loadShows(
    tx,
    totals.map(({ eventId }) => eventId),
  );
  return totals
    .map((total) => ({
      ...pick(total, [...RECEIPT_KEYS, 'tickets']),
      event: shows.get(total.eventId)!,
    }))
    .toSorted((a, b) => b.tickets - a.tickets || b.salesMinor - a.salesMinor);
};

const hasSalesOrRefunds = ({ tickets, salesMinor, refundedMinor }: SalesFigures): boolean =>
  tickets > 0 || salesMinor > 0 || refundedMinor > 0;

/** One for all that share a key, with their sums. What else it says is the first one's. */
const mergeBy = (sales: DailySales[], key: (day: DailySales) => string): DailySales[] =>
  [...Map.groupBy(sales, key).values()].map((group) => ({
    ...group[0]!,
    ...addUp(NOTHING, group),
  }));

const loadBookedByDay = (tx: Tx, { start, end }: Period, eventId?: string) => {
  const day = reportDay(bookings.createdAt);
  return tx
    .select({
      day,
      eventId: bookings.eventId,
      currency: bookings.currency,
      tickets: sumWhere(ticketsInHold),
      refundedTickets: sumWhere(ticketsInHold, sql`${bookings.cancelledAt} is not null`),
      outsideMinor: sumWhere(bookings.totalMinor, isSoldOutsideKataar),
    })
    .from(bookings)
    .innerJoin(holds, eq(holds.id, bookings.holdId))
    .where(
      and(
        gte(bookings.createdAt, start),
        lt(bookings.createdAt, end),
        eventId === undefined ? undefined : eq(bookings.eventId, eventId),
      ),
    )
    .groupBy(day, bookings.eventId, bookings.currency);
};

const hasEverSold = async (tx: Tx): Promise<boolean> => {
  return (await tx.select({ id: bookings.id }).from(bookings).limit(1)).length > 0;
};
