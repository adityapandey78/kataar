'use client';
import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { useForget } from '@/common/hooks/use-answer';
import {
  announceDone,
  announceFailed,
  reasonFor,
  type Says,
  Stopped,
} from '@/common/helpers/operation';
import { messageOf } from '@/common/services/api';

interface Options<Answer> {
  /** Goes to the next page once it worked. The button stays busy until that page is there. */
  leave?(answer: Answer): unknown;
  /** Which button was pressed, where one action serves several. The main one needs no name. */
  button?: string;
}

/** One thing a person can ask for: whether it is running and why it was refused. */
export const useAction = (explain: (error: unknown) => string = messageOf) => {
  const [state, setState] = useState<'idle' | 'working' | 'leaving'>('idle');
  const [pressed, setPressed] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const [about] = useState(() => ({}));
  const forget = useForget();

  // The browser's Back may bring the page again just as it was left, and that was busy
  useEffect(() => {
    if (state !== 'leaving') {
      return;
    }
    const comeBack = ({ persisted }: PageTransitionEvent) => {
      if (persisted) {
        setState('idle');
      }
    };
    window.addEventListener('pageshow', comeBack);
    return () => window.removeEventListener('pageshow', comeBack);
  }, [state]);

  /** True when it worked. `says` is for what changes something: a toast then tells how it went, also when the person has left the page. */
  const run = async <Answer>(
    action: () => Promise<Answer>,
    says?: Says<Answer>,
    { leave, button }: Options<Answer> = {},
  ): Promise<boolean> => {
    setState('working');
    setPressed(button);
    setError(null);
    try {
      const answer = await action();
      if (says) {
        announceDone(about, says, answer);
      }
      setState(leave ? 'leaving' : 'idle');
      leave?.(answer);
      return true;
    } catch (caught) {
      if (caught instanceof Stopped) {
        // At once, because the keyboard goes back to the button next, and one that is busy cannot take it
        flushSync(() => setState('idle'));
        return false;
      }
      setFailure(caught);
      setError(reasonFor(caught, says, explain));
      if (says) {
        announceFailed(about, says, caught);
      }
      setState('idle');
      return false;
    } finally {
      // Also after a no, and without an answer: something may be other than what we remember
      if (says || leave) {
        forget();
      }
    }
  };

  return {
    busy: state !== 'idle',
    /** The button that was pressed last. */ pressed,
    error,
    /** What `error` is about, where a page says more than a sentence. */ failure:
      error === null ? null : failure,
    run,
    clearError: () => setError(null),
  };
};
