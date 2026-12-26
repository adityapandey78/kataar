'use client';
import { useApiQuery } from '@/common/hooks/use-api-query';
import { useSignedIn } from '@/common/hooks/use-signed-in';
import { storeTicketsQuery } from '@/modules/tickets/services/tickets-api';
import type { StoreTickets } from '@/modules/tickets/types/hooks';

export const useStoreTickets = (storeSlug: string): StoreTickets => {
  const { viewer, error: signInError, refresh: retrySignIn } = useSignedIn(storeSlug);
  const { data, isFetching, error, reload } = useApiQuery(
    viewer && storeTicketsQuery(viewer.email, storeSlug),
  );
  return {
    tickets: data ?? null,
    isFetching,
    email: viewer?.email ?? null,
    error: signInError ?? error,
    reload: signInError ? retrySignIn : reload,
  };
};
