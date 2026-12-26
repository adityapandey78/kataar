'use client';
import { useEffect } from 'react';
import { codeOf, statusOf } from '@/common/services/api';
import { ENTRY_REFUSAL } from '@/modules/event/constants/waiting-room';
import { RATE_LIMIT_WAIT_MS, toEntryRefusal } from '@/modules/event/helpers/room';
import { enterRoom } from '@/modules/event/services/gate-api';
import type { UseRoomEntryOptions } from '@/modules/event/types/hooks';

/**
 * Lets in whoever was called: `calledPlace` is their place then. Their turn begins when they see it, because time that runs
 * in a hidden tab would be lost. The three callbacks must keep their identity.
 */
export const useRoomEntry = (
  eventId: string,
  calledPlace: string | undefined,
  { onAdmitted, onTurnOver, onPlaceLost }: UseRoomEntryOptions,
) => {
  useEffect(() => {
    if (!calledPlace) {
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    let isStopped = false;
    let isEntering = false;
    const enter = async () => {
      if (isEntering || document.visibilityState !== 'visible') {
        return;
      }
      clearTimeout(timer);
      isEntering = true;
      try {
        const admission = await enterRoom(eventId, calledPlace);
        if (!isStopped) {
          onAdmitted(admission);
        }
      } catch (failure) {
        if (isStopped) {
          return;
        }
        switch (toEntryRefusal(codeOf(failure))) {
          case ENTRY_REFUSAL.TURN_OVER:
            return onTurnOver();
          case ENTRY_REFUSAL.PLACE_LOST:
            return onPlaceLost();
          case ENTRY_REFUSAL.TRY_AGAIN:
            timer = setTimeout(
              () => void enter(),
              statusOf(failure) === 429 ? RATE_LIMIT_WAIT_MS : 4_000 + Math.random() * 2_000,
            );
        }
      } finally {
        isEntering = false;
      }
    };
    const enterWhenVisible = () => void enter();
    enterWhenVisible();
    document.addEventListener('visibilitychange', enterWhenVisible);
    return () => {
      isStopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', enterWhenVisible);
    };
  }, [calledPlace, eventId, onAdmitted, onTurnOver, onPlaceLost]);
};
