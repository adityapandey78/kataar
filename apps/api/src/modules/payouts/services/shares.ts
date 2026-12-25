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

/** Only money Razorpay holds, in rupees, can be sent through Razorpay. */
const paidOutHere = and(
  eq(checkouts.provider, PAYMENT_PROVIDER.RAZORPAY),
  eq(journalEntries.currency, PAYOUT_CURRENCY),
)!;
const share = sql<number>`-sum(${ledgerLines.amountMinor})`.mapWith(Number);

/** The organizer's share of every sale and refund, from the ledger. */
// ponytail: reads every ledger line of the organization, once a day and when the page opens. Keep running balances per
// event when an organizer grows past the point where that is quick (see receiptsByShow).
const shares = (tx: Tx) =>
  tx
    .select({ eventId: holds.eventId, currency: journalEntries.currency, amountMinor: share })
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

/** What is still owed for each event, the one that ends first at the top. Negative when its tickets were refunded after it was paid out. */
export const owedByEvent = async (tx: Tx) => {
  const earned = await shares(tx).where(paidOutHere);
  if (earned.length === 0) {
    return [];
  }
  const paid = await tx
    .select({
      eventId: payoutLines.eventId,
      amountMinor: sql<number>`sum(${payoutLines.amountMinor})`.mapWith(Number),
    })
    .from(payoutLines)
    .innerJoin(payouts, eq(payouts.id, payoutLines.payoutId))
    .where(ne(payouts.status, PAYOUT_STATUS.FAILED))
    .groupBy(payoutLines.eventId);
  const paidFor = new Map(paid.map(({ eventId, amountMinor }) => [eventId, amountMinor]));
  const shows = await tx
    .select({
      id: events.id,
      name: events.name,
      startsAt: events.startsAt,
      overAt: latestEnd,
      timezone: venues.timezone,
      stopped: sql<boolean>`${events.stoppedBecause} is not null`,
      isCancelled,
    })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .where(
      inArray(
        events.id,
        earned.map(({ eventId }) => eventId),
      ),
    )
    .orderBy(latestEnd, events.id);
  const earnedBy = new Map(earned.map(({ eventId, amountMinor }) => [eventId, amountMinor]));
  return (
    shows
      .map(({ isCancelled: isOff, ...event }) => ({
        event,
        isOff,
        amountMinor: earnedBy.get(event.id)! - (paidFor.get(event.id) ?? 0),
      }))
      // What a cancelled event has earned is on its way back to the buyers, also while some of its refunds are still to be written down
      .filter(({ isOff, amountMinor }) => (isOff ? amountMinor < 0 : amountMinor !== 0))
      .map(({ event, amountMinor }) => ({ event, amountMinor }))
  );
};

/** The organizer's share of sales that payouts do not cover, per currency. */
export const owedElsewhere = async (tx: Tx) => {
  const totals = new Map<string, number>();
  for (const { currency, amountMinor } of await shares(tx).where(not(paidOutHere))) {
    totals.set(currency, (totals.get(currency) ?? 0) + amountMinor);
  }
  return [...totals]
    .filter(([, amountMinor]) => amountMinor !== 0)
    .map(([currency, amountMinor]) => ({ currency, amountMinor }));
};
