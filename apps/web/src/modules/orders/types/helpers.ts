import type { EMPTY_REASON } from '@/common/constants/looks';

export interface Nothing {
  filtered: boolean;
  line:
    typeof EMPTY_REASON.NOTHING_YET | typeof EMPTY_REASON.NO_MATCH | typeof EMPTY_REASON.ALL_DONE;
  title: string;
  text?: string;
}

export interface About {
  money: string;
  buyer: string;
  tickets: number;
}
