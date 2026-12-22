'use client';
import { useEffect, useState } from 'react';
import { useSignedIn } from '@/common/hooks/use-signed-in';
import { messageOf } from '@/common/services/api';
import { getTickets } from '@/modules/tickets/services/tickets-api';
import type { Ticket } from '@/modules/tickets/types';

/** The signed-in person's tickets in this store; null while loading. */
export function useWallet(storeSlug: string): { tickets: Ticket[] | null; error: string | null } {
  const signedIn = useSignedIn(storeSlug) !== null;
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!signedIn) return;
    let current = true;
    getTickets(storeSlug).then(
      (wallet) => current && setTickets(wallet.tickets),
      (failure: unknown) => current && setError(messageOf(failure)),
    );
    return () => {
      current = false;
    };
  }, [signedIn, storeSlug]);

  return { tickets, error };
}
