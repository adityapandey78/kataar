'use client';
import { useEffect } from 'react';
import { removeStoredPlace, storePlace } from '@/modules/event/helpers/place-store';
import type { StoredPlace } from '@/modules/event/types/helpers';

/** The device remembers what the page knows. Nothing is changed while `place` is undefined, which is until the device has been asked. */
export const usePlaceStorage = (
  eventId: string,
  email: string | null,
  place: StoredPlace | null | undefined,
) => {
  useEffect(() => {
    if (!email || place === undefined) {
      return;
    }
    if (place) {
      storePlace(eventId, email, place);
    } else {
      removeStoredPlace(eventId);
    }
  }, [place, email, eventId]);
};
