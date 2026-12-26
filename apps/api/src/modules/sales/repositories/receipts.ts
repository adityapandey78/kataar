import { and, eq, gt, gte, inArray, isNull, lt, type SQL, sql } from 'drizzle-orm';
import { type Receipt, REPORT_TIMEZONE } from '@kataar/shared';
import {
  JOURNAL_ENTRY_KIND,
  type JournalEntryKind,
  LEDGER_ACCOUNT,
  type LedgerAccount,
} from '@/common/constants/ledger.js';
import { isCheckoutOfBooking } from '@/common/db/booking-payment.js';
import {
  bookings,
  checkouts,
  events,
  holds,
  journalEntries,
  ledgerLines,
  refunds,
  venues,
} from '@/common/db/schema/index.js';
import { sumWhere } from '@/common/db/sum-where.js';
import type { Tx } from '@/common/types/db.js';
import type { Period } from '@/modules/sales/types/domain.js';

/** A moment's day in the sales report. */
export const reportDay = (moment: typeof journalEntries.createdAt | typeof bookings.createdAt) =>
  sql<string>`(${moment} at time zone ${sql.raw(`'${REPORT_TIMEZONE}'`)})::date::text`;

/** A booking the organizer confirmed without a payment through Kataar, whatever has become of it. */
export const isPaidOutsideKataar: SQL = and(
  gt(bookings.totalMinor, 0),
  sql`not exists (select 1 from ${checkouts} where ${isCheckoutOfBooking})`,
)!;

/** An order that the organizer sold and not the store. Of one that the organizer paid for through Kataar, the checkout stays on its hold. */
export const isBoxOfficeOrder = sql`(${bookings.id} is not null and ${holds.checkoutId} is null and (${holds.buyerId} is null or ${bookings.paidBy} is not null))`;

export const isSoldOutsideKataar: SQL = and(isNull(bookings.cancelledAt), isPaidOutsideKataar)!;

/** Every ledger line that belongs to an order, with whose it is. */
const orderLedger = (tx: Tx) =>
  tx
    .select({
      checkoutId: sql<string>`${checkouts.id}`.as('order_checkout_id'),
      eventId: holds.eventId,
      currency: journalEntries.currency,
      createdAt: journalEntries.createdAt,
      day: reportDay(journalEntries.createdAt).as('day'),
      kind: journalEntries.kind,
      account: ledgerLines.account,
      amountMinor: ledgerLines.amountMinor,
    })
    .from(journalEntries)
    .innerJoin(ledgerLines, eq(ledgerLines.entryId, journalEntries.id))
    // A sale and its booking fee are recorded against the checkout, everything else against a refund of one
    .leftJoin(refunds, eq(refunds.id, journalEntries.referenceId))
    .innerJoin(
      checkouts,
      sql`${checkouts.id} = coalesce(${refunds.checkoutId}, ${journalEntries.referenceId})`,
    )
    .innerJoin(holds, eq(holds.id, checkouts.holdId))
    .as('order_ledger');

type OrderLines = Pick<ReturnType<typeof orderLedger>, 'account' | 'amountMinor' | 'kind'>;

/** Credits are negative in the ledger; what is owed or earned reads better positive. */
const sumCredits = (
  { account, amountMinor }: Pick<OrderLines, 'account' | 'amountMinor'> | typeof ledgerLines,
  ofAccount: LedgerAccount,
) => sql<number>`-${sumWhere(amountMinor, sql`${account} = ${ofAccount}`)}`.mapWith(Number);
/** What entries of one kind moved on an account, whichever way. */
const sumMoved = (
  { kind, account, amountMinor }: OrderLines,
  ofKind: JournalEntryKind,
  onAccount: LedgerAccount,
) =>
  sql<number>`abs(${sumWhere(amountMinor, sql`${kind} = ${ofKind} and ${account} = ${onAccount}`)})`.mapWith(
    Number,
  );

const receiptColumns = (lines: OrderLines) => ({
  salesMinor: sumMoved(lines, JOURNAL_ENTRY_KIND.SALE, LEDGER_ACCOUNT.GATEWAY_CLEARING),
  refundedMinor: sumMoved(lines, JOURNAL_ENTRY_KIND.SALE_REVERSAL, LEDGER_ACCOUNT.REFUNDS_PAYABLE),
  feeMinor: sumCredits(lines, LEDGER_ACCOUNT.PLATFORM_FEE_REVENUE),
  gstMinor: sumCredits(lines, LEDGER_ACCOUNT.GST_PAYABLE),
  yoursMinor: sumCredits(lines, LEDGER_ACCOUNT.ORGANIZER_PAYABLE),
});

/** What each show brought in, one row per currency, from the ledger. */
// ponytail: reads every ledger line of the organization, also for one show: 177 ms at 17,600 orders, and an open show
// page asks every 15 seconds. Keep running balances per show when an organizer grows past that.
export const loadReceiptsByShow = (
  tx: Tx,
  eventId?: string,
): Promise<(Receipt & { eventId: string; owedToBuyersMinor: number })[]> => {
  const lines = orderLedger(tx);
  return tx
    .select({
      eventId: lines.eventId,
      currency: lines.currency,
      ...receiptColumns(lines),
      owedToBuyersMinor: sumCredits(lines, LEDGER_ACCOUNT.REFUNDS_PAYABLE),
    })
    .from(lines)
    .where(eventId === undefined ? undefined : eq(lines.eventId, eventId))
    .groupBy(lines.eventId, lines.currency);
};

/** The same for each day of a period. */
export const loadReceiptsByDay = (
  tx: Tx,
  { start, end }: Period,
  eventId?: string,
): Promise<(Receipt & { day: string; eventId: string })[]> => {
  const lines = orderLedger(tx);
  return tx
    .select({
      day: lines.day,
      eventId: lines.eventId,
      currency: lines.currency,
      ...receiptColumns(lines),
    })
    .from(lines)
    .where(
      and(
        gte(lines.createdAt, start),
        lt(lines.createdAt, end),
        eventId === undefined ? undefined : eq(lines.eventId, eventId),
      ),
    )
    .groupBy(lines.day, lines.eventId, lines.currency);
};

/** What some orders brought in so far, by checkout. */
export const loadReceiptsByCheckout = async (
  tx: Tx,
  checkoutIds: string[],
): Promise<Map<string, Receipt>> => {
  if (checkoutIds.length === 0) {
    return new Map();
  }
  const lines = orderLedger(tx);
  const rows = await tx
    .select({ checkoutId: lines.checkoutId, currency: lines.currency, ...receiptColumns(lines) })
    .from(lines)
    .where(inArray(lines.checkoutId, checkoutIds))
    .groupBy(lines.checkoutId, lines.currency);
  return new Map(rows.map(({ checkoutId, ...receipt }) => [checkoutId, receipt]));
};

/** One checkout's share for Kataar, the state and the organizer. All zero when it never became a sale. */
export const loadSaleSplit = async (
  tx: Tx,
  checkoutId: string,
): Promise<{ feeMinor: number; gstMinor: number; yoursMinor: number }> => {
  const [split] = await tx
    .select({
      feeMinor: sumCredits(ledgerLines, LEDGER_ACCOUNT.PLATFORM_FEE_REVENUE),
      gstMinor: sumCredits(ledgerLines, LEDGER_ACCOUNT.GST_PAYABLE),
      yoursMinor: sumCredits(ledgerLines, LEDGER_ACCOUNT.ORGANIZER_PAYABLE),
    })
    .from(journalEntries)
    .innerJoin(ledgerLines, eq(ledgerLines.entryId, journalEntries.id))
    .where(sql`${journalEntries.kind} = 'sale' and ${journalEntries.referenceId} = ${checkoutId}`);
  return split!;
};

/** What a receipt says about its show, by id. */
export const loadShows = async (tx: Tx, eventIds: string[]) => {
  const rows = await tx
    .select({
      id: events.id,
      name: events.name,
      startsAt: events.startsAt,
      timezone: venues.timezone,
    })
    .from(events)
    .innerJoin(venues, eq(venues.id, events.venueId))
    .where(inArray(events.id, eventIds));
  return new Map(rows.map((show) => [show.id, show]));
};
