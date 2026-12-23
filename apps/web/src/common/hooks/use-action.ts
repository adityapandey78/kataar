'use client';
import { useState } from 'react';
import { messageOf } from '@/common/services/api';

/** One thing a person can ask for: whether it is running and why it was refused. */
export function useAction(explain: (error: unknown) => string = messageOf) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** True when it worked. */
  const run = async (action: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (failure) {
      setError(explain(failure));
      return false;
    } finally {
      setBusy(false);
    }
  };

  return { busy, error, run, clearError: () => setError(null) };
}
