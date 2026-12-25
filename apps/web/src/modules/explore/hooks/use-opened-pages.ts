import { useState } from 'react';
import { useAction } from '@/common/hooks/use-action';
import { api } from '@/common/services/api';
import type { Results } from '@/modules/explore/types';

// ponytail: the last list only, in memory, so that Back from an event finds the pages that were opened. Another list
// or a reload starts at the top; keep them by address if people ask for more.
let opened: { query: string; after: string | null; pages: Results[] } = { query: '', after: null, pages: [] };

/** One question's answer, page after page. It starts with the page the server drew, and Back finds those that were opened. */
export function useOpenedPages(query: string, first: Results) {
  const [more, setMore] = useState(() => (opened.query === query && opened.after === first.nextCursor ? opened.pages : []));
  const { busy, error, run } = useAction();
  const cursor = (more.at(-1) ?? first).nextCursor;

  const load = () =>
    run(async () => {
      const pages = [...more, await api<Results>('GET', `/v1/discover?${query}&cursor=${cursor}`)];
      opened = { query, after: first.nextCursor, pages };
      setMore(pages);
    });

  return { pages: [first, ...more], more: { shown: cursor !== null, busy, error, onMore: load } };
}
