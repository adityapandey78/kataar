import type { Filters, Results, ShelvesAnswer } from '@/modules/explore/types/explore';

export interface ExplorePageProps {
  filters: Filters;
  query: string;
  /** Null after an error, and while the first answer is on its way. */
  results: Results | null;
  shelves: ShelvesAnswer | null;
  error: string | null;
}
