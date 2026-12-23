import { Injectable } from '@nestjs/common';
import { and, eq, gt, inArray, isNull, sql, sum } from 'drizzle-orm';
import type { MoneyView } from '@kataar/shared';
import type { Tx } from '@/common/db/db.js';
import { bookings, checkouts, events, venues } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import { receiptsByShow } from '@/modules/sales/services/receipts.js';

const LISTED_SHOWS = 100;

type Total = MoneyView['totals'][number];

@Injectable()
export class MoneyService {
  constructor(private readonly tenantDb: TenantDb) {}

  view(principal: Principal): Promise<MoneyView> {
    assertCan(principal, 'order.read');
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const receipts = await receiptsByShow(tx);
      const totals = new Map<string, Total>();
      const totalOf = (currency: string): Total => {
        const total = totals.get(currency) ?? { currency, salesMinor: 0, refundedMinor: 0, feeMinor: 0, gstMinor: 0, yoursMinor: 0, owedToBuyersMinor: 0, outsideMinor: 0 };
        totals.set(currency, total);
        return total;
      };
      for (const { eventId: _eventId, currency, ...amounts } of receipts) {
        const total = totalOf(currency);
        for (const name of Object.keys(amounts) as (keyof typeof amounts)[]) total[name] += amounts[name];
      }
      for (const { currency, outsideMinor } of await soldOutside(tx)) totalOf(currency).outsideMinor = outsideMinor;

      // A late payment that went straight back is no sale
      const sold = receipts.filter(({ salesMinor }) => salesMinor > 0);
      const shows = await showsOf(tx, sold.map(({ eventId }) => eventId));
      return {
        totals: [...totals.values()].toSorted((a, b) => a.currency.localeCompare(b.currency)),
        shows: sold
          .map(({ eventId, owedToBuyersMinor: _owed, ...receipt }) => ({ ...receipt, event: shows.get(eventId)! }))
          .toSorted((a, b) => b.event.startsAt.getTime() - a.event.startsAt.getTime())
          .slice(0, LISTED_SHOWS),
      };
    });
  }
}

async function showsOf(tx: Tx, eventIds: string[]) {
  const rows = await tx
    .select({ id: events.id, name: events.name, startsAt: events.startsAt, timezone: venues.timezone })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .where(inArray(events.id, eventIds));
  return new Map(rows.map((show) => [show.id, show]));
}

/** Bookings the organizer confirmed without a payment through Kataar. */
function soldOutside(tx: Tx) {
  return tx
    .select({ currency: bookings.currency, outsideMinor: sum(bookings.totalMinor).mapWith(Number) })
    .from(bookings)
    .where(and(isNull(bookings.cancelledAt), gt(bookings.totalMinor, 0), sql`not exists (select 1 from ${checkouts} where ${checkouts.holdId} = ${bookings.holdId} and ${checkouts.status} <> 'failed')`))
    .groupBy(bookings.currency);
}
