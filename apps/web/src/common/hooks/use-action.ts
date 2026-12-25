'use client';
import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { ACTION_STATE } from '@/common/constants/progress';
import { announceDone, announceFailed, reasonFor, Stopped } from '@/common/helpers/operation';
import { useForget } from '@/common/hooks/use-answer';
import { messageOf } from '@/common/services/api';
import type { Says } from '@/common/types/helpers';
import type { UseActionOptions } from '@/common/types/hooks';

/** One thing a person can ask for: whether it is running and why it was refused. */
export const useAction = (explain: (error: unknown) => string = messageOf) => {
  const [state, setState] = useState<
    typeof ACTION_STATE.IDLE | typeof ACTION_STATE.WORKING | typeof ACTION_STATE.LEAVING
  >(ACTION_STATE.IDLE);
  const [pressed, setPressed] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const [about] = useState(() => ({}));
  const forget = useForget();

  // The browser's Back may bring the page again just as it was left, and that was busy
  useEffect(() => {
    if (state !== ACTION_STATE.LEAVING) {
      return;
    }
    const comeBack = ({ persisted }: PageTransitionEvent) => {
      if (persisted) {
        setState(ACTION_STATE.IDLE);
      }
    };
    window.addEventListener('pageshow', comeBack);
    return () => window.removeEventListener('pageshow', comeBack);
  }, [state]);

  /** True when it worked. `says` is for what changes something: a toast then tells how it went, also when the person has left the page. */
  const run = async <Answer>(
    action: () => Promise<Answer>,
    says?: Says<Answer>,
    { leave, button }: UseActionOptions<Answer> = {},
  ): Promise<boolean> => {
    setState(ACTION_STATE.WORKING);
    setPressed(button);
    setError(null);
    try {
      const answer = await action();
      if (says) {
        announceDone(about, says, answer);
      }
      setState(leave ? ACTION_STATE.LEAVING : ACTION_STATE.IDLE);
      leave?.(answer);
      return true;
    } catch (caught) {
      if (caught instanceof Stopped) {
        // At once, because the keyboard goes back to the button next, and one that is busy cannot take it
        flushSync(() => setState(ACTION_STATE.IDLE));
        return false;
      }
      setFailure(caught);
      setError(reasonFor(caught, says, explain));
      if (says) {
        announceFailed(about, says, caught);
      }
      setState(ACTION_STATE.IDLE);
      return false;
    } finally {
      // Also after a no, and without an answer: something may be other than what we remember
      if (says || leave) {
        forget();
      }
    }
  };

  return {
    busy: state !== ACTION_STATE.IDLE,
    /** The button that was pressed last. */ pressed,
    error,
    /** What `error` is about, where a page says more than a sentence. */ failure:
      error === null ? null : failure,
    run,
    clearError: () => setError(null),
  };
};
