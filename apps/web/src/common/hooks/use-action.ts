'use client';
import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { ACTION_STATE } from '@/common/constants/progress';
import {
  announceDone,
  announceFailed,
  reasonFor,
  ActionCancelledError,
} from '@/common/helpers/announce-result';
import { logFailure } from '@/common/helpers/log-failure';
import { useClearPrivateQueries } from '@/common/hooks/use-api-query';
import { messageOf } from '@/common/services/api';
import type { ActionMessages } from '@/common/types/helpers';
import type { UseActionOptions } from '@/common/types/hooks';

export const useAction = (explain: (error: unknown) => string = messageOf) => {
  const [state, setState] = useState<
    typeof ACTION_STATE.IDLE | typeof ACTION_STATE.WORKING | typeof ACTION_STATE.LEAVING
  >(ACTION_STATE.IDLE);
  const [pressed, setPressed] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const [operation] = useState(() => ({}));
  const clearPrivateQueries = useClearPrivateQueries();

  // The browser's Back may bring the page again just as it was left, and that was busy
  useEffect(() => {
    if (state !== ACTION_STATE.LEAVING) {
      return;
    }
    const reviveOnReturn = ({ persisted }: PageTransitionEvent) => {
      if (persisted) {
        setState(ACTION_STATE.IDLE);
      }
    };
    window.addEventListener('pageshow', reviveOnReturn);
    return () => window.removeEventListener('pageshow', reviveOnReturn);
  }, [state]);

  /** True when it worked. `messages` is for what changes something. */
  const run = async <Answer>(
    action: () => Promise<Answer>,
    messages?: ActionMessages<Answer>,
    { navigate, buttonName }: UseActionOptions<Answer> = {},
  ): Promise<boolean> => {
    setState(ACTION_STATE.WORKING);
    setPressed(buttonName);
    setError(null);
    try {
      const answer = await action();
      if (messages) {
        announceDone(operation, messages, answer);
      }
      setState(navigate ? ACTION_STATE.LEAVING : ACTION_STATE.IDLE);
      navigate?.(answer);
      return true;
    } catch (thrown) {
      if (thrown instanceof ActionCancelledError) {
        // At once, because the keyboard goes back to the button next, and one that is busy cannot take it
        flushSync(() => setState(ACTION_STATE.IDLE));
        return false;
      }
      logFailure(thrown);
      setFailure(thrown);
      setError(reasonFor(thrown, messages, explain));
      if (messages) {
        announceFailed(operation, messages, thrown);
      }
      setState(ACTION_STATE.IDLE);
      return false;
    } finally {
      // Also after a no, and without an answer: something may be other than what we remember
      if (messages || navigate) {
        clearPrivateQueries();
      }
    }
  };

  return {
    busy: state !== ACTION_STATE.IDLE,
    pressed,
    error,
    failure: error === null ? null : failure,
    run,
    clearError: () => setError(null),
  };
};
