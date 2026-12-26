'use client';
import { useState } from 'react';
import { announceDone, announceFailed } from '@/common/helpers/announce-result';
import { statusOf } from '@/common/services/api';
import { explainJoinFailure, joinMessages } from '@/modules/event/helpers/event-messages';
import { RATE_LIMIT_WAIT_MS } from '@/modules/event/helpers/room';
import { getRoomPass } from '@/modules/event/services/event-api';
import { takePlace } from '@/modules/event/services/gate-api';
import type { UseJoinRoomOptions } from '@/modules/event/types/hooks';

/** What the toast is about: joining again takes the place of having failed to. */
const JOINING = {};

export const useJoinRoom = ({
  storeSlug,
  eventId,
  isSignedIn,
  areSalesOpen,
  onJoined,
  refetchEvent,
  onSignedOut,
  onError,
  runWithCheck,
}: UseJoinRoomOptions) => {
  const [isJoining, setIsJoining] = useState(false);
  const join = async () => {
    if (!isSignedIn) {
      return onSignedOut();
    }
    setIsJoining(true);
    onError(null);
    try {
      const { pass } = await runWithCheck((check) => getRoomPass(storeSlug, eventId, check));
      onJoined(await takePlacePatiently(eventId, pass));
      announceDone(JOINING, joinMessages, areSalesOpen);
    } catch (failure) {
      switch (statusOf(failure)) {
        case 401:
          return onSignedOut();
        case 404:
        case 409:
          refetchEvent();
      }
      announceFailed(JOINING, joinMessages, failure);
      onError(explainJoinFailure(failure)); // until the event says so itself
    } finally {
      setIsJoining(false);
    }
  };
  return { isJoining, join };
};

/** Too many of their pages may have asked at once. That passes, so it is only said when it did not. */
const takePlacePatiently = (eventId: string, pass: string) =>
  takePlace(eventId, pass).catch(async (failure: unknown) => {
    if (statusOf(failure) !== 429) {
      throw failure;
    }
    await new Promise((resolve) => setTimeout(resolve, RATE_LIMIT_WAIT_MS));
    return takePlace(eventId, pass);
  });
