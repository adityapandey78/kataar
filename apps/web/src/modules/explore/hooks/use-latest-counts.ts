import { useState } from 'react';
import type { Counts } from '@/modules/explore/types/explore';

/** An error counts nothing, and the title should not forget what can be chosen. */
export const useLatestCounts = (counts: Counts | null): Counts | null => {
  const [latestCounts, setLatestCounts] = useState(counts);
  if (counts && counts !== latestCounts) {
    setLatestCounts(counts);
  }
  return latestCounts;
};
