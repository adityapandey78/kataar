'use client';
import { useEffect, useState } from 'react';
import { api, messageOf } from './api';
import type { Ticket } from './types';
import { useSignedIn } from './use-signed-in';

/** The signed-in person's tickets in this store; null while loading. */
export function useWallet(storeSlug: string): { tickets: Ticket[] | null; error: string | null } {
  const signedIn = useSignedIn(storeSlug) !== null;
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!signedIn) return;
    let current = true;
    api<{ tickets: Ticket[] }>('GET', `/v1/store/${storeSlug}/tickets`).then(
      (wallet) => current && setTickets(wallet.tickets),
      (failure: unknown) => current && setError(messageOf(failure)),
    );
    return () => {
      current = false;
    };
  }, [signedIn, storeSlug]);

  return { tickets, error };
}
