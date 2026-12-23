'use client';
import { useState } from 'react';
import { announceDone, announceFailed, reasonFor, type Says } from '@/common/helpers/operation';
import { messageOf } from '@/common/services/api';

/** One thing a person can ask for: whether it is running and why it was refused. */
export function useAction(explain: (error: unknown) => string = messageOf) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const [about] = useState(() => ({}));

  /** True when it worked. `says` is for what changes something: a toast then tells how it went, also when the person has left the page. */
  const run = async <Answer>(action: () => Promise<Answer>, says?: Says<Answer>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      const answer = await action();
      if (says) announceDone(about, says, answer);
      return true;
    } catch (caught) {
      setFailure(caught);
      setError(reasonFor(caught, says, explain));
      if (says) announceFailed(about, says, caught);
      return false;
    } finally {
      setBusy(false);
    }
  };

  return { busy, error, /** What `error` is about, where a page says more than a sentence. */ failure: error === null ? null : failure, run, clearError: () => setError(null) };
}
