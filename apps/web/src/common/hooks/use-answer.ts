'use client';
import { hashKey, type QueryClient, useQuery, useQueryClient } from '@tanstack/react-query';
import { use, useCallback, useState } from 'react';
import { AccountContext } from '@/common/hooks/use-account';
import { WHO } from '@/common/services/account';
import { messageOf } from '@/common/services/api';
import type { Answer, Options, Question, UseAnswer } from '@/common/types/hooks';

/** For numbers that change while somebody looks at them. */
export const REFRESH_MS = 15_000;

const useAnyAnswer = <T>(
  question: Question<T> | null,
  { every = false, unseen = false, keep = false, fresh = false }: Options<T> = {},
): Answer<T | null> => {
  const queryKey = useOwnKey(question?.key ?? NO_QUESTION, fresh);
  const rhythm = ({ state }: { state: { data: T | undefined } }) =>
    typeof every === 'function' ? every(state.data) : every;
  const query = useQuery<T>({
    queryKey,
    queryFn: () => question!.ask(),
    enabled: question !== null,
    staleTime: ({ state }) => (question?.once && state.data ? Infinity : 0),
    refetchInterval: rhythm,
    refetchIntervalInBackground: unseen,
    refetchOnWindowFocus: (asked) => rhythm(asked) !== false && 'always',
    ...(fresh && { gcTime: 0 }),
  });
  const id = hashKey(queryKey);
  const shown = useShown<T | null>(id, question ? query.data : null, query.error, keep);
  const again = useReload(id, query.refetch);
  const asks = question !== null;
  // The library would ask even for a question that is switched off
  const reload = useCallback(async () => {
    if (asks) {
      await again();
    }
  }, [asks, again]);
  return {
    ...shown,
    get asking() {
      return query.isFetching;
    },
    reload,
  };
};

/** The answer to a question. It is shown out of memory if it was asked before, and asked again at once. Without a question it is null. */
export const useAnswer = useAnyAnswer as UseAnswer;

const NO_QUESTION = ['nothing'];

/** Two people, or two organizations of one person, never share an answer. */
export const useOwnKey = (key: readonly unknown[], fresh = false): readonly unknown[] => {
  const dashboard = use(AccountContext);
  const whose = dashboard
    ? [{ person: dashboard.account.user.id, organization: dashboard.active.id }]
    : [];
  return [...whose, ...key, ...(fresh ? ['fresh'] : [])];
};

/** What stays on screen. The library forgets an error while it asks again, and an answer as soon as the question is another one. */
export const useShown = <T>(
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
  const outdated = data === undefined;
  const before = outdated && (keep || last.id === id) ? last : { data, error: null };
  const now = { id, data: before.data, error: error ? messageOf(error) : before.error };
  if (now.id !== last.id || now.data !== last.data || now.error !== last.error) {
    setLast(now);
  }
  return { data: now.data, error: now.error, outdated: outdated && now.data !== undefined };
};

export const useReload = (id: string, refetch: () => Promise<unknown>) => {
  const client = useQueryClient();
  return useCallback(async () => {
    // An answer that is on its way may not know yet what was changed
    await client.cancelQueries({ predicate: ({ queryHash }) => queryHash === id });
    await refetch();
  }, [client, id, refetch]);
};

/** Whatever belongs to somebody and is not on screen, so that no page opens with what is no longer true, or no longer theirs. */
export const forgetTheirs = (client: QueryClient) =>
  client.removeQueries({
    type: 'inactive',
    predicate: ({ queryKey: [whose] }) => typeof whose === 'object' || whose === WHO,
  });

/** For after a change. `useAction` does it by itself. */
export const useForget = () => {
  const client = useQueryClient();
  return useCallback(() => forgetTheirs(client), [client]);
};
