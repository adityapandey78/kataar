import type { Filters, Results, ShelvesAnswer } from '@/modules/explore/types/explore';

export interface ExplorePageProps {
  filters: Filters;
  /** What was asked of the API. More pages ask the same. */
  query: string;
  /** Null after an error, and while the first answer is on its way. */
  results: Results | null;
  /** For a page that nothing narrows but a city. It is as good without them, so nobody is told when they do not come. */
  shelves: ShelvesAnswer | null;
  error: string | null;
}
