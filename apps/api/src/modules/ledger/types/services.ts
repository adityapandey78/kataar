import type { JournalEntryKind } from '@/common/constants/ledger.js';
import type { Posting } from '@/modules/ledger/types/domain.js';

export interface JournalEntry {
  orgId: string;
  kind: JournalEntryKind;
  referenceId: string;
  /** Which time, for what can happen again to the same reference. Left out: the first. */
  attempt?: number;
  currency: string;
  postings: Posting[];
}
