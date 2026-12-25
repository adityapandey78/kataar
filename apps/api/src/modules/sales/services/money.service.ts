import { Injectable } from '@nestjs/common';
import { sum } from 'drizzle-orm';
import { type MoneyView, PERMISSION } from '@kataar/shared';
import { bookings } from '@/common/db/schema/index.js';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import type { Tx } from '@/common/types/db.js';
import type { Principal } from '@/common/types/principal.js';
import { assertCan } from '@/modules/auth/helpers/permissions.js';
import { addUp } from '@/modules/sales/domain/add-up.js';
import {
  loadReceiptsByShow,
  loadShows,
  isSoldOutsideKataar,
} from '@/modules/sales/repositories/receipts.js';
import type { CurrencyTotal } from '@/modules/sales/types/services.js';

const MOST_SHOWS = 100;
const NO_MONEY = {
  salesMinor: 0,
  refundedMinor: 0,
  feeMinor: 0,
  gstMinor: 0,
  yoursMinor: 0,
  owedToBuyersMinor: 0,
};

@Injectable()
export class MoneyService {
  constructor(private readonly tenantDb: TenantDb) {}

  loadMoney(principal: Principal): Promise<MoneyView> {
    assertCan(principal, PERMISSION.ORDER_READ);
    return this.tenantDb.withTenant(principal.orgId, async (tx) => {
      const receipts = await loadReceiptsByShow(tx);
      const totals = addUpByCurrency(receipts, await loadOutsideTotals(tx));

      // A late payment that went straight back is no sale
      const sold = receipts.filter(({ salesMinor }) => salesMinor > 0);
      const shows = await loadShows(
        tx,
        sold.map(({ eventId }) => eventId),
      );
      return {
        totals,
        shows: sold
          .map(({ eventId, owedToBuyersMinor: _owed, ...receipt }) => ({
            ...receipt,
            event: shows.get(eventId)!,
          }))
          .toSorted((a, b) => b.event.startsAt.getTime() - a.event.startsAt.getTime())
          .slice(0, MOST_SHOWS),
      };
    });
  }
}

/** Money that never went through Kataar, by currency. */
const loadOutsideTotals = async (tx: Tx): Promise<Map<string, number>> => {
  const totals = await tx
    .select({ currency: bookings.currency, outsideMinor: sum(bookings.totalMinor).mapWith(Number) })
    .from(bookings)
    .where(isSoldOutsideKataar)
    .groupBy(bookings.currency);
  return new Map(totals.map(({ currency, outsideMinor }) => [currency, outsideMinor]));
};

const addUpByCurrency = (
  receipts: Awaited<ReturnType<typeof loadReceiptsByShow>>,
  outsideByCurrency: Map<string, number>,
): CurrencyTotal[] => {
  const receiptsByCurrency = Map.groupBy(receipts, ({ currency }) => currency);
  const currencies = new Set([...receiptsByCurrency.keys(), ...outsideByCurrency.keys()]);
  return [...currencies]
    .toSorted((a, b) => a.localeCompare(b))
    .map((currency) => ({
      currency,
      ...addUp(NO_MONEY, receiptsByCurrency.get(currency) ?? []),
      outsideMinor: outsideByCurrency.get(currency) ?? 0,
    }));
};
