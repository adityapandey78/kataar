import type { LedgerAccount } from '@/common/constants/ledger.js';

export interface Posting {
  account: LedgerAccount;
  amountMinor: number;
}

export interface SaleSplit {
  feeMinor: number;
  gstMinor: number;
  payableMinor: number;
}
