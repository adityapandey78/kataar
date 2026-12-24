'use client';
import { useState } from 'react';
import { MoreButton } from '@/common/components/more-button';
import { ShowCard } from '@/common/components/show-card';
import { useAction } from '@/common/hooks/use-action';
import { api } from '@/common/services/api';
import type { Results } from '@/modules/explore/types';

// ponytail: the last list only, in memory, so that Back from an event finds the pages that were opened. Another list
// or a reload starts at the top; keep them by address if people ask for more.
let opened: { query: string; after: string | null; pages: Results[] } = { query: '', after: null, pages: [] };

export const RESULT_GRID = 'grid grid-cols-2 gap-x-4 gap-y-9 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-7 lg:gap-y-12';

/** One question's answer. Mount it anew for another question. */
export function ResultList({ query, first }: { query: string; first: Results }) {
  const [more, setMore] = useState(() => (opened.query === query && opened.after === first.nextCursor ? opened.pages : []));
  const { busy, error, run } = useAction();
  const cursor = (more.at(-1) ?? first).nextCursor;
  // Something may have gone on sale between two pages and pushed an event onto both
  const events = [...new Map([first, ...more].flatMap((page) => page.events).map((event) => [event.id, event])).values()];

  const load = () =>
    run(async () => {
      const pages = [...more, await api<Results>('GET', `/v1/discover?${query}&cursor=${cursor}`)];
      opened = { query, after: first.nextCursor, pages };
      setMore(pages);
    });

  return (
    <>
      <ul className={RESULT_GRID}>
        {events.map((event) => (
          <li key={event.id} className="min-w-0">
            <ShowCard slug={event.store.slug} event={event} now={first.now} storeName={event.store.name} />
          </li>
        ))}
      </ul>
      <MoreButton shown={cursor !== null} busy={busy} error={error} onMore={load} />
    </>
  );
}
