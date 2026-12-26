import type { QueryResult } from '@/common/types/hooks';

/** Its data is null when this person may not ask for it, or nobody needs it. */
export type Block<T> = Pick<QueryResult<T>, 'data' | 'error' | 'reload'> & {
  /** As it stands in a sentence: "your latest orders". */
  what: string;
};
