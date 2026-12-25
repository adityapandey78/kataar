import { journalEntries, ledgerLines } from '@/common/db/schema/index.js';
import type { Tx } from '@/common/types/db.js';
import { assertBalanced } from '@/modules/ledger/domain/postings.js';
import type { JournalEntry } from '@/modules/ledger/types/services.js';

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
