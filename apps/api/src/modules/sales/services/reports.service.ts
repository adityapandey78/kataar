import { Injectable } from '@nestjs/common';
import { and, eq, gte, lt, sql } from 'drizzle-orm';
import { PERMISSION, type Receipt, type SalesDay, type SalesReport } from '@kataar/shared';
import type { Tx } from '@/common/db/db.js';
import { ticketsInHold } from '@/common/db/hold-size.js';
import { bookings, holds } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import { type Period, periodOf } from '@/modules/sales/domain/period.js';
import type { ReportQueryDto } from '@/modules/sales/dto/report-query.dto.js';
import {
  receiptsByDay,
  reportDay,
  showsOf,
  soldOutside,
} from '@/modules/sales/services/receipts.js';

/** What one show did on one day in one currency: everything in the report is a sum of these. */
type Part = Receipt & {
  day: string;
  eventId: string;
  tickets: number;
  refundedTickets: number;
  outsideMinor: number;
};
type Counts = Omit<Part, 'day' | 'eventId' | 'currency'>;

const NOTHING: Counts = {
  tickets: 0,
  refundedTickets: 0,
  outsideMinor: 0,
  salesMinor: 0,
  refundedMinor: 0,
  feeMinor: 0,
  gstMinor: 0,
  yoursMinor: 0,
};
const COUNTED = Object.keys(NOTHING) as (keyof Counts)[];

/** How sales went in a period. */
@Injectable()
export class ReportsService {
  constructor(private readonly tenantDb: TenantDb) {}

  sales(principal: Principal, { from, to, eventId }: ReportQueryDto): Promise<SalesReport> {
    assertCan(principal, PERMISSION.ORDER_READ);
    const period = periodOf({ from, to });
    return this.tenantDb.forReport(principal.orgId, async (tx) => {
      const booked = await bookedByDay(tx, period, eventId);
      const paid = await receiptsByDay(tx, period, eventId);
      const parts: Part[] = [
        ...booked.map((part) => ({ ...NOTHING, ...part })),
        ...paid.map((part) => ({ ...NOTHING, ...part })),
      ];
      const { tickets, refundedTickets } = addUp(parts);
      const shows = sumBy(parts, ({ eventId: show, currency }) => `${show} ${currency}`);
      const events = await showsOf(
        tx,
        shows.map((show) => show.eventId),
      );
      return {
        everSold: parts.length > 0 || (await hasSold(tx)),
        tickets,
        refundedTickets,
        totals: sumBy(parts, ({ currency }) => currency)
          .filter(
            ({ salesMinor, refundedMinor, outsideMinor }) =>
              salesMinor > 0 || refundedMinor > 0 || outsideMinor > 0,
          )
          .map(({ outsideMinor, ...part }) => ({ ...receiptOf(part), outsideMinor }))
          .toSorted((a, b) => a.currency.localeCompare(b.currency)),
        days: sumBy(parts, ({ day, currency }) => `${day} ${currency}`)
          .map(dayOf)
          .filter((day) => day.tickets > 0 || day.salesMinor > 0 || day.refundedMinor > 0)
          .toSorted((a, b) => a.day.localeCompare(b.day)),
        shows: shows
          .filter((show) => show.tickets > 0 || show.salesMinor > 0 || show.refundedMinor > 0)
          .map((show) => ({
            ...receiptOf(show),
            tickets: show.tickets,
            event: events.get(show.eventId)!,
          }))
          .toSorted((a, b) => b.tickets - a.tickets || b.salesMinor - a.salesMinor),
      };
    });
  }
}

const receiptOf = ({
  currency,
  salesMinor,
  refundedMinor,
  feeMinor,
  gstMinor,
  yoursMinor,
}: Receipt): Receipt => ({ currency, salesMinor, refundedMinor, feeMinor, gstMinor, yoursMinor });
const dayOf = ({ day, currency, tickets, salesMinor, refundedMinor }: Part): SalesDay => ({
  day,
  currency,
  tickets,
  salesMinor,
  refundedMinor,
});

const addUp = (parts: Counts[]): Counts => {
  const total = { ...NOTHING };
  for (const part of parts) {
    for (const name of COUNTED) {
      total[name] += part[name];
    }
  }
  return total;
};

/** One sum for all that share a key. What else it says is the first one's. */
const sumBy = (parts: Part[], key: (part: Part) => string): Part[] =>
  [...Map.groupBy(parts, key).values()].map((group) => ({ ...group[0]!, ...addUp(group) }));

const total = (what: typeof ticketsInHold | typeof bookings.totalMinor, where = sql`true`) =>
  sql<number>`coalesce(sum(${what}) filter (where ${where}), 0)`.mapWith(Number);

const bookedByDay = (tx: Tx, { start, end }: Period, eventId?: string) => {
  const day = reportDay(bookings.createdAt);
  return tx
    .select({
      day,
      eventId: bookings.eventId,
      currency: bookings.currency,
      tickets: total(ticketsInHold),
      refundedTickets: total(ticketsInHold, sql`${bookings.cancelledAt} is not null`),
      outsideMinor: total(bookings.totalMinor, soldOutside),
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

const hasSold = async (tx: Tx): Promise<boolean> => {
  return (await tx.select({ id: bookings.id }).from(bookings).limit(1)).length > 0;
};
