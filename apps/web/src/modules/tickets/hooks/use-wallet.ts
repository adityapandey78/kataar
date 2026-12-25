'use client';
import { useAnswer } from '@/common/hooks/use-answer';
import { useSignedIn } from '@/common/hooks/use-signed-in';
import { walletQuestion } from '@/modules/tickets/services/tickets-api';
import type { Ticket } from '@/modules/tickets/types';

interface Wallet {
  /** Null while loading. */
  tickets: Ticket[] | null;
  /** They may be out of memory, and one that was bought since is missing. */
  asking: boolean;
  /** Whose they are. */
  email: string | null;
  error: string | null;
  reload(): Promise<void>;
}

/** The signed-in person's tickets in this store. */
export const useWallet = (storeSlug: string): Wallet => {
  const { viewer, error: unknown, refresh } = useSignedIn(storeSlug);
  const { data, asking, error, reload } = useAnswer(
    viewer && walletQuestion(viewer.email, storeSlug),
  );
  return {
    tickets: data ?? null,
    asking,
    email: viewer?.email ?? null,
    error: unknown ?? error,
    reload: unknown ? refresh : reload,
  };
};
