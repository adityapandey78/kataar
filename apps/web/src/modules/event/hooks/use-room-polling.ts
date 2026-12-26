'use client';
import { useEffect, useState } from 'react';
import type { Json, RoomView } from '@kataar/shared';
import { statusOf } from '@/common/services/api';
import { countMisses, getPollDelay, isRoomGone } from '@/modules/event/helpers/room';
import { getRoom } from '@/modules/event/services/gate-api';
import type { UseRoomPollingOptions } from '@/modules/event/types/hooks';

export const useRoomPolling = (
  eventId: string,
  { isRunning, placeNumber, hasSalesOpened, onAnswer, onRoomGone }: UseRoomPollingOptions,
): boolean => {
  const [isReconnecting, setIsReconnecting] = useState(false);
  useEffect(() => {
    if (!isRunning) {
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    let isStopped = false;
    let isRoomExpected = placeNumber !== undefined;
    let misses = 0;
    const poll = async () => {
      let latest: Json<RoomView> | null = null;
      try {
        latest = await getRoom(eventId);
        if (isStopped) {
          return;
        }
        isRoomExpected = true;
        misses = 0;
        setIsReconnecting(false);
        onAnswer(latest);
      } catch (failure) {
        if (isStopped) {
          return;
        }
        misses = countMisses(statusOf(failure), misses);
        setIsReconnecting(misses === 0);
        if (isRoomExpected && isRoomGone(misses)) {
          onRoomGone();
        }
      }
      const answeredAt = latest ? Date.parse(latest.now) : 0;
      timer = setTimeout(
        () => void poll(),
        getPollDelay(latest, answeredAt, Math.random(), hasSalesOpened),
      );
    };
    void poll();
    return () => {
      isStopped = true;
      clearTimeout(timer);
    };
  }, [isRunning, eventId, placeNumber, hasSalesOpened, onAnswer, onRoomGone]);
  return isReconnecting;
};
