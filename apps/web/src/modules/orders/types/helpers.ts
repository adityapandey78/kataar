import type { EMPTY_REASON } from '@/common/constants/looks';

export interface EmptyListText {
  isFiltered: boolean;
  reason:
    typeof EMPTY_REASON.NOTHING_YET | typeof EMPTY_REASON.NO_MATCH | typeof EMPTY_REASON.ALL_DONE;
  title: string;
  text?: string;
}

export interface RefundInfo {
  money: string;
  buyer: string;
  tickets: number;
}
