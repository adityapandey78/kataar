'use client';
import {
  hashKey,
  type InfiniteData,
  useInfiniteQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useCallback } from 'react';
import {
  type Question,
  type Rhythm,
  useOwnKey,
  useReload,
  useShown,
} from '@/common/hooks/use-answer';
import { messageOf } from '@/common/services/api';

/** A list the API sends in pages. */
export interface ListQuestion<Page> extends Pick<Question<Page>, 'key'> {
  ask(cursor: string | null): Promise<Page>;
}

interface Options<Page> {
  /** As in `useAnswer`, but only while no more than the first page is open: rows that someone is reading further down must not move. */
  every?: Rhythm<Page>;
  /** The first page as the server drew it. It is not asked for again. */
  first?: Page;
}

/** What `LongList` needs at the end of the rows. */
export interface NextPage {
  exists: boolean;
  busy: boolean;
  error: string | null;
  load(): void;
}

/** A list, page after page. Opened again it comes out of memory with every page that was open. */
export const useList = <Page extends { nextCursor: string | null }>(
  { key, ask }: ListQuestion<Page>,
  { every = false, first }: Options<Page> = {},
) => {
  type Pages = InfiniteData<Page, string | null>;
  const queryKey = useOwnKey(key);
  const rhythm = ({
    state: { data, fetchMeta },
  }: {
    state: { data: Pages | undefined; fetchMeta: { fetchMore?: unknown } | null };
  }) => {
    // A next page that did not come counts too: a new first page would forget that, and ask for the next one again
    if (data && (data.pages.length > 1 || fetchMeta?.fetchMore)) {
      return false;
    }
    return typeof every === 'function' ? every(data?.pages[0]) : every;
  };
  const query = useInfiniteQuery<Page, Error, Pages, readonly unknown[], string | null>({
    queryKey,
    queryFn: ({ pageParam }) => ask(pageParam),
    initialPageParam: null,
    getNextPageParam: ({ nextCursor }) => nextCursor,
    refetchInterval: rhythm,
    refetchOnWindowFocus: (asked) => rhythm(asked) !== false && 'always',
    ...(first && { initialData: { pages: [first], pageParams: [null] }, enabled: false }),
  });
  const id = hashKey(queryKey);
  const { isFetchingNextPage: busy, isFetchNextPageError, fetchNextPage } = query;
  // Until the first page of a new question arrives, the old list stays on screen, but cannot be continued
  const { data, error, outdated } = useShown(
    id,
    query.data,
    isFetchNextPageError ? null : query.error,
    true,
  );
  const client = useQueryClient();
  const again = useReload(id, query.refetch);
  const next: NextPage = {
    exists: query.hasNextPage && !outdated,
    busy,
    error: isFetchNextPageError && !busy ? messageOf(query.error) : null,
    load: () => void fetchNextPage(),
  };
  return {
    pages: data?.pages ?? [],
    error,
    /** What is on screen answers the previous question. */
    outdated,
    next,
    /** Starts again from the newest. The first page stays until then. */
    reload: useCallback(async () => {
      client.setQueriesData<Pages>({ predicate: ({ queryHash }) => queryHash === id }, (list) =>
        list && list.pages.length > 1
          ? { pages: list.pages.slice(0, 1), pageParams: [null] }
          : undefined,
      );
      await again();
    }, [client, id, again]),
  };
};
