'use client';
import { useAnswer } from '@/common/hooks/use-answer';
import { useSignedIn } from '@/common/hooks/use-signed-in';
import { walletQuestion } from '@/modules/tickets/services/tickets-api';
import type { Wallet } from '@/modules/tickets/types/hooks';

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
