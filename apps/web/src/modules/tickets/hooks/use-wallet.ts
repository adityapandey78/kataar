'use client';
import { useCallback } from 'react';
import { useLoaded } from '@/common/hooks/use-loaded';
import { useSignedIn } from '@/common/hooks/use-signed-in';
import { getTickets } from '@/modules/tickets/services/tickets-api';
import type { Ticket } from '@/modules/tickets/types';

interface Wallet {
  /** Null while loading. */
  tickets: Ticket[] | null;
  /** Whose they are. */
  email: string | null;
  error: string | null;
  reload(): Promise<void>;
}

/** The signed-in person's tickets in this store. */
export function useWallet(storeSlug: string): Wallet {
  const { viewer, error: unknown, refresh } = useSignedIn(storeSlug);
  const signedIn = viewer !== null;
  const { data, error, reload } = useLoaded(useCallback(async () => (signedIn ? (await getTickets(storeSlug)).tickets : null), [signedIn, storeSlug]));
  return { tickets: data ?? null, email: viewer?.email ?? null, error: unknown ?? error, reload: unknown ? refresh : reload };
}
