'use client';
import { useCallback } from 'react';
import { useLoaded } from '@/common/hooks/use-loaded';
import { useSignedIn } from '@/common/hooks/use-signed-in';
import { getTickets } from '@/modules/tickets/services/tickets-api';
import type { Ticket } from '@/modules/tickets/types';

/** The signed-in person's tickets in this store; null while loading. */
export function useWallet(storeSlug: string): { tickets: Ticket[] | null; error: string | null } {
  const signedIn = useSignedIn(storeSlug) !== null;
  const { data, error } = useLoaded(useCallback(async () => (signedIn ? (await getTickets(storeSlug)).tickets : null), [signedIn, storeSlug]));
  return { tickets: data ?? null, error };
}
