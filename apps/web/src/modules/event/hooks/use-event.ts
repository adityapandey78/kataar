'use client';
import { useCallback, useEffect, useState } from 'react';
import { EVENT_STATUS } from '@kataar/shared';
import type { EventDetails } from '@/common/types/event';
import { getEvent } from '@/modules/event/services/event-api';

/** A crowd that learns of a change in the same moment asks for the event over so long. */
export const CROWD_MS = 30_000;
const TRY_AGAIN_MS = 5_000;

/**
 * The event of a page that stands open for hours. It is asked for from the API, and not by loading the page again: everyone who
 * waits would do that in the same moment, through our web server, which the API takes for a single visitor.
 */
export const useEvent = (storeSlug: string, loaded: EventDetails) => {
  const [event, setEvent] = useState(loaded);
  const [asking, setAsking] = useState<{ withinMs: number } | null>(null);

  useEffect(() => {
    if (!asking) {
      return;
    }
    let stopped = false;
    const askIn = (delay: number) =>
      setTimeout(() => {
        getEvent(storeSlug, loaded.id).then(
          (latest) => {
            if (stopped) {
              return;
            }
            setEvent(latest);
            setAsking(null);
          },
          () => {
            if (!stopped) {
              timer = askIn(TRY_AGAIN_MS * (1 + Math.random()));
            } // until then, what is known still holds
          },
        );
      }, delay);
    let timer = askIn(Math.random() * asking.withinMs);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [asking, storeSlug, loaded.id]);

  /** Asks for the event as it is now, at some moment `withinMs`. */
  const lookAgain = useCallback((withinMs = 0) => setAsking({ withinMs }), []);
  /** For someone who has just been told so. Whether its organizer closed it or Kataar did is told by the event itself. */
  const close = useCallback(() => {
    setEvent((current) => ({ ...current, status: EVENT_STATUS.CLOSED }));
    lookAgain(CROWD_MS);
  }, [lookAgain]);
  return { event, lookAgain, close };
};
