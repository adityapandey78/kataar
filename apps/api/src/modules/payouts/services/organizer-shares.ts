import { sumBy } from 'es-toolkit';
import { and, eq, inArray, ne, not, sql } from 'drizzle-orm';
import { PAYMENT_PROVIDER, PAYOUT_CURRENCY, PAYOUT_STATUS } from '@kataar/shared';
import { LEDGER_ACCOUNT } from '@/common/constants/ledger.js';
import { latestEnd } from '@/common/db/event-moves.js';
import { isCancelled } from '@/common/db/event-times.js';
import {
  checkouts,
  events,
  holds,
  journalEntries,
  ledgerLines,
  payoutLines,
  payouts,
  refunds,
  venues,
} from '@/common/db/schema/index.js';
import type { Tx } from '@/common/types/db.js';
import { isOwed } from '@/modules/payouts/domain/payout-rules.js';
import type { OwedEvent } from '@/modules/payouts/types/services.js';

/** Only money Razorpay holds, in rupees, can be sent through Razorpay. */
const isPaidOutHere = and(
  eq(checkouts.provider, PAYMENT_PROVIDER.RAZORPAY),
  eq(journalEntries.currency, PAYOUT_CURRENCY),
)!;

/** The event that ends first at the top. */
export const loadOwedByEvent = async (tx: Tx): Promise<OwedEvent[]> => {
  const shares = await selectShares(tx).where(isPaidOutHere);
  if (shares.length === 0) {
    return [];
  }
  const paidOut = await loadPaidOutByEvent(tx);
  const shareOf = new Map(shares.map(({ eventId, amountMinor }) => [eventId, amountMinor]));
  const soldEvents = await loadEvents(tx, [...shareOf.keys()]);
  return soldEvents.flatMap(({ wasCancelled, ...event }) => {
    const amountMinor = shareOf.get(event.id)! - (paidOut.get(event.id) ?? 0);
    return isOwed(amountMinor, wasCancelled) ? [{ event, amountMinor }] : [];
  });
};

/** The organizer's share of sales that payouts do not cover, per currency. */
export const loadOwedElsewhere = async (tx: Tx) => {
  const shares = await selectShares(tx).where(not(isPaidOutHere));
  return [...Map.groupBy(shares, ({ currency }) => currency)]
    .map(([currency, ofCurrency]) => ({
      currency,
      amountMinor: sumBy(ofCurrency, ({ amountMinor }) => amountMinor),
    }))
    .filter(({ amountMinor }) => amountMinor !== 0);
};

/** The organizer's share of every sale and refund, from the ledger. */
// ponytail: reads every ledger line of the organization, once a day and when the page opens. Keep running balances per
// event when an organizer grows past the point where that is quick (see loadReceiptsByShow).
const selectShares = (tx: Tx) =>
  tx
    .select({
      eventId: holds.eventId,
      currency: journalEntries.currency,
      // Credits are negative in the ledger
      amountMinor: sql<number>`-sum(${ledgerLines.amountMinor})`.mapWith(Number),
    })
    .from(journalEntries)
    .innerJoin(
      ledgerLines,
      and(
        eq(ledgerLines.entryId, journalEntries.id),
        eq(ledgerLines.account, LEDGER_ACCOUNT.ORGANIZER_PAYABLE),
      ),
    )
    // A sale is recorded against its checkout, everything else against a refund of one
    .leftJoin(refunds, eq(refunds.id, journalEntries.referenceId))
    .innerJoin(
      checkouts,
      sql`${checkouts.id} = coalesce(${refunds.checkoutId}, ${journalEntries.referenceId})`,
    )
    .innerJoin(holds, eq(holds.id, checkouts.holdId))
    .groupBy(holds.eventId, journalEntries.currency);

const loadPaidOutByEvent = async (tx: Tx): Promise<Map<string, number>> => {
  const paidOut = await tx
    .select({
      eventId: payoutLines.eventId,
      amountMinor: sql<number>`sum(${payoutLines.amountMinor})`.mapWith(Number),
    })
    .from(payoutLines)
    .innerJoin(payouts, eq(payouts.id, payoutLines.payoutId))
    .where(ne(payouts.status, PAYOUT_STATUS.FAILED))
    .groupBy(payoutLines.eventId);
  return new Map(paidOut.map(({ eventId, amountMinor }) => [eventId, amountMinor]));
};

const loadEvents = (tx: Tx, eventIds: string[]) =>
  tx
    .select({
      id: events.id,
      name: events.name,
      startsAt: events.startsAt,
      overAt: latestEnd,
      timezone: venues.timezone,
      stopped: sql<boolean>`${events.stoppedBecause} is not null`,
      wasCancelled: isCancelled,
    })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .where(inArray(events.id, eventIds))
    .orderBy(latestEnd, events.id);
