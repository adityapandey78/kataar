import type { JournalEntryKind } from '@/common/constants/ledger.js';
import type { Tx } from '@/common/db/db.js';
import { journalEntries, ledgerLines } from '@/common/db/schema/index.js';
import { assertBalanced, type Posting } from '@/modules/ledger/domain/postings.js';

export interface JournalEntry {
  orgId: string;
  kind: JournalEntryKind;
  referenceId: string;
  /** Which time, for what can happen again to the same reference. Left out: the first. */
  attempt?: number;
  currency: string;
  postings: Posting[];
}

/**
 * Records a journal entry inside the caller's transaction, so it commits or rolls back with the change it records.
 * Returns false when this kind of entry was already posted for the reference: retries are safe.
 */
export const postEntry = async (tx: Tx, entry: JournalEntry): Promise<boolean> => {
  assertBalanced(entry.postings);
  const [created] = await tx
    .insert(journalEntries)
    .values({
      orgId: entry.orgId,
      kind: entry.kind,
      referenceId: entry.referenceId,
      attempt: entry.attempt,
      currency: entry.currency,
    })
    .onConflictDoNothing({
      target: [
        journalEntries.orgId,
        journalEntries.kind,
        journalEntries.referenceId,
        journalEntries.attempt,
      ],
    })
    .returning({ id: journalEntries.id });
  if (!created) {
    return false;
  }

  await tx.insert(ledgerLines).values(
    entry.postings.map((posting) => ({
      orgId: entry.orgId,
      entryId: created.id,
      account: posting.account,
      amountMinor: posting.amountMinor,
    })),
  );
  return true;
};
