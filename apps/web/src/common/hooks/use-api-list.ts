'use client';
import {
  hashKey,
  type InfiniteData,
  useInfiniteQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useCallback } from 'react';
import { useOwnerQueryKey, useReload, useStickyResult } from '@/common/hooks/use-api-query';
import { messageOf } from '@/common/services/api';
import type { ListQueryDefinition, NextPage, UseListOptions } from '@/common/types/hooks';

export const useApiList = <Page extends { nextCursor: string | null }>(
  { key, fetch }: ListQueryDefinition<Page>,
  { refetchInterval = false, firstPage }: UseListOptions<Page> = {},
) => {
  type Pages = InfiniteData<Page, string | null>;
  const queryKey = useOwnerQueryKey(key);
  const nextRefetch = ({
    state: { data, fetchMeta },
  }: {
    state: { data: Pages | undefined; fetchMeta: { fetchMore?: unknown } | null };
  }) => {
    // A next page that did not come counts too: a new first page would forget that, and ask for the next one again
    if (data && (data.pages.length > 1 || fetchMeta?.fetchMore)) {
      return false;
    }
    return typeof refetchInterval === 'function'
      ? refetchInterval(data?.pages[0])
      : refetchInterval;
  };
  const query = useInfiniteQuery<Page, Error, Pages, readonly unknown[], string | null>({
    queryKey,
    queryFn: ({ pageParam }) => fetch(pageParam),
    initialPageParam: null,
    getNextPageParam: ({ nextCursor }) => nextCursor,
    refetchInterval: nextRefetch,
    refetchOnWindowFocus: (focusedQuery) => nextRefetch(focusedQuery) !== false && 'always',
    ...(firstPage && { initialData: { pages: [firstPage], pageParams: [null] }, enabled: false }),
  });
  const id = hashKey(queryKey);
  const { isFetchingNextPage: busy, isFetchNextPageError, fetchNextPage } = query;
  // Until the first page of a new question arrives, the old list stays on screen, but cannot be continued
  const { data, error, isPreviousData } = useStickyResult(
    id,
    query.data,
    isFetchNextPageError ? null : query.error,
    true,
  );
  const client = useQueryClient();
  const refetch = useReload(id, query.refetch);
  const next: NextPage = {
    exists: query.hasNextPage && !isPreviousData,
    busy,
    error: isFetchNextPageError && !busy ? messageOf(query.error) : null,
    load: () => void fetchNextPage(),
  };
  return {
    pages: data?.pages ?? [],
    error,
    isPreviousData,
    next,
    reload: useCallback(async () => {
      client.setQueriesData<Pages>({ predicate: ({ queryHash }) => queryHash === id }, (list) =>
        list && list.pages.length > 1
          ? { pages: list.pages.slice(0, 1), pageParams: [null] }
          : undefined,
      );
      await refetch();
    }, [client, id, refetch]),
  };
};
