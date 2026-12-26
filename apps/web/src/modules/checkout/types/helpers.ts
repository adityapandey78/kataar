import type { NoticeContent } from '@/common/types/components';

export type Problem = NoticeContent & {
  needsSignIn?: boolean;
};

export interface PaymentAttempt {
  isFree: boolean;
  /** In a window that they closed, before anybody here heard of the payment. */
  mayHavePaidBefore: boolean;
}
