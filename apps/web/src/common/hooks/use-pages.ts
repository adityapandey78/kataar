'use client';
import { useCallback, useState } from 'react';
import { useAction } from '@/common/hooks/use-action';
import { useLoaded } from '@/common/hooks/use-loaded';

/** A list the API sends in pages. `fetchPage` must keep its identity while the question stays the same. */
export function usePages<Page extends { nextCursor: string | null }>(fetchPage: (cursor: string | null) => Promise<Page>) {
  const first = useLoaded(useCallback(async () => ({ of: fetchPage, page: await fetchPage(null) }), [fetchPage]));
  const [older, setOlder] = useState<{ of: typeof fetchPage; pages: Page[] }>({ of: fetchPage, pages: [] });
  const { busy, error: moreError, run } = useAction();
  // Until the first page of a new question arrives, the old one stays on screen, but cannot be continued
  const outdated = first.data !== undefined && first.data.of !== fetchPage;
  // Later pages of another question do not belong under this one
  const later = older.of === fetchPage ? older.pages : [];
  const pages = first.data ? [first.data.page, ...later] : [];
  const cursor = pages.at(-1)?.nextCursor ?? null;

  return {
    pages,
    error: first.error,
    moreError,
    busy,
    /** What is on screen answers the previous question. */
    outdated,
    hasMore: cursor !== null && !outdated,
    more: () => run(async () => setOlder({ of: fetchPage, pages: [...later, await fetchPage(cursor)] })),
    /** Starts again from the newest. */
    reload: async () => {
      await first.reload();
      setOlder({ of: fetchPage, pages: [] });
    },
  };
}
