import { eq, sql } from 'drizzle-orm';
import type { Receipt } from '@kataar/shared';
import type { JournalEntryKind, LedgerAccount } from '@/common/constants/ledger.js';
import type { Tx } from '@/common/db/db.js';
import { checkouts, holds, journalEntries, ledgerLines, refunds } from '@/common/db/schema/index.js';

/** Credits are negative in the ledger; what is owed or earned reads better positive. */
const credited = (account: LedgerAccount) => sql<number>`-coalesce(sum(${ledgerLines.amountMinor}) filter (where ${ledgerLines.account} = ${account}), 0)`.mapWith(Number);
const moved = (kind: JournalEntryKind, account: LedgerAccount) =>
  sql<number>`abs(coalesce(sum(${ledgerLines.amountMinor}) filter (where ${journalEntries.kind} = ${kind} and ${ledgerLines.account} = ${account}), 0))`.mapWith(Number);

/** What each show brought in, one row per currency, from the ledger. */
// ponytail: reads every ledger line of the organization, also for one show: 177 ms at 17,600 orders, and an open show
// page asks every 15 seconds. Keep running balances per show when an organizer grows past that.
export function receiptsByShow(tx: Tx, eventId?: string): Promise<(Receipt & { eventId: string; owedToBuyersMinor: number })[]> {
  return (
    tx
      .select({
        eventId: holds.eventId,
        currency: journalEntries.currency,
        salesMinor: moved('sale', 'gateway_clearing'),
        refundedMinor: moved('sale_reversal', 'refunds_payable'),
        feeMinor: credited('platform_fee_revenue'),
        gstMinor: credited('gst_payable'),
        yoursMinor: credited('organizer_payable'),
        owedToBuyersMinor: credited('refunds_payable'),
      })
      .from(journalEntries)
      .innerJoin(ledgerLines, eq(ledgerLines.entryId, journalEntries.id))
      // A sale is recorded against its checkout, everything else against a refund of one
      .leftJoin(refunds, eq(refunds.id, journalEntries.referenceId))
      .innerJoin(checkouts, sql`${checkouts.id} = coalesce(${refunds.checkoutId}, ${journalEntries.referenceId})`)
      .innerJoin(holds, eq(holds.id, checkouts.holdId))
      .where(eventId === undefined ? undefined : eq(holds.eventId, eventId))
      .groupBy(holds.eventId, journalEntries.currency)
  );
}

/** One checkout's share for Kataar, the state and the organizer. All zero when it never became a sale. */
export async function saleSplit(tx: Tx, checkoutId: string): Promise<{ feeMinor: number; gstMinor: number; yoursMinor: number }> {
  const [split] = await tx
    .select({ feeMinor: credited('platform_fee_revenue'), gstMinor: credited('gst_payable'), yoursMinor: credited('organizer_payable') })
    .from(journalEntries)
    .innerJoin(ledgerLines, eq(ledgerLines.entryId, journalEntries.id))
    .where(sql`${journalEntries.kind} = 'sale' and ${journalEntries.referenceId} = ${checkoutId}`);
  return split!;
}
