'use client';
import { hashKey, type QueryClient, useQuery, useQueryClient } from '@tanstack/react-query';
import { use, useCallback, useState } from 'react';
import { AccountContext } from '@/common/hooks/use-account';
import { ACCOUNT_QUERY_KEY } from '@/common/services/account';
import { messageOf } from '@/common/services/api';
import type { QueryResult, QueryOptions, QueryDefinition, UseApiQuery } from '@/common/types/hooks';

export const REFRESH_MS = 15_000;

const useAnyAnswer = <T>(
  definition: QueryDefinition<T> | null,
  {
    refetchInterval = false,
    refetchInBackground = false,
    keepPrevious = false,
    skipCache = false,
  }: QueryOptions<T> = {},
): QueryResult<T | null> => {
  const isEnabled = definition !== null;
  const queryKey = useOwnerQueryKey(definition?.key ?? NO_QUERY_KEY, skipCache);
  const nextRefetch = ({ state }: { state: { data: T | undefined } }) =>
    typeof refetchInterval === 'function' ? refetchInterval(state.data) : refetchInterval;
  const query = useQuery<T>({
    queryKey,
    queryFn: () => definition!.fetch(),
    enabled: isEnabled,
    staleTime: ({ state }) => (definition?.fetchOnce && state.data ? Infinity : 0),
    refetchInterval: nextRefetch,
    refetchIntervalInBackground: refetchInBackground,
    refetchOnWindowFocus: (focusedQuery) => nextRefetch(focusedQuery) !== false && 'always',
    ...(skipCache && { gcTime: 0 }),
  });
  const id = hashKey(queryKey);
  const result = useStickyResult<T | null>(
    id,
    isEnabled ? query.data : null,
    query.error,
    keepPrevious,
  );
  const refetch = useReload(id, query.refetch);
  // The library would ask even for a query that is switched off
  const reload = useCallback(async () => {
    if (isEnabled) {
      await refetch();
    }
  }, [isEnabled, refetch]);
  return {
    ...result,
    get isFetching() {
      return query.isFetching;
    },
    reload,
  };
};

/** Without a question it is null. */
export const useApiQuery = useAnyAnswer as UseApiQuery;

const NO_QUERY_KEY = ['nothing'];

/** Two people, or two organizations of one person, never share an answer. */
export const useOwnerQueryKey = (
  key: readonly unknown[],
  skipCache = false,
): readonly unknown[] => {
  const dashboard = use(AccountContext);
  const owner = dashboard
    ? [{ person: dashboard.account.user.id, organization: dashboard.active.id }]
    : [];
  return [...owner, ...key, ...(skipCache ? ['skipCache'] : [])];
};

/** The library forgets an error while it asks again, and an answer as soon as the question is another one. */
export const useStickyResult = <T>(
  id: string,
  data: T | undefined,
  error: Error | null,
  keep: boolean,
) => {
  const [last, setLast] = useState<{ id: string; data: T | undefined; error: string | null }>({
    id,
    data: undefined,
    error: null,
  });
  const isMissing = data === undefined;
  const shown = isMissing && (keep || last.id === id) ? last : { data, error: null };
  const now = { id, data: shown.data, error: error ? messageOf(error) : shown.error };
  if (now.id !== last.id || now.data !== last.data || now.error !== last.error) {
    setLast(now);
  }
  return { data: now.data, error: now.error, isPreviousData: isMissing && now.data !== undefined };
};

export const useReload = (id: string, refetch: () => Promise<unknown>) => {
  const client = useQueryClient();
  return useCallback(async () => {
    // An answer that is on its way may not know yet what was changed
    await client.cancelQueries({ predicate: ({ queryHash }) => queryHash === id });
    await refetch();
  }, [client, id, refetch]);
};

/** So that no page opens with what is no longer true, or no longer theirs. */
export const clearPrivateQueries = (client: QueryClient) =>
  client.removeQueries({
    type: 'inactive',
    predicate: ({ queryKey: [owner] }) => typeof owner === 'object' || owner === ACCOUNT_QUERY_KEY,
  });

/** `useAction` does it by itself. */
export const useClearPrivateQueries = () => {
  const client = useQueryClient();
  return useCallback(() => clearPrivateQueries(client), [client]);
};
