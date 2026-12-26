'use client';
import { useCallback, useEffect, useState } from 'react';
import { EVENT_STATUS } from '@kataar/shared';
import type { EventDetails } from '@/common/types/event';
import { REFETCH_SPREAD_MS } from '@/modules/event/constants/waiting-room';
import { getEvent } from '@/modules/event/services/event-api';

const RETRY_MS = 5_000;

/**
 * The event of a page that stands open for hours. It is asked for from the API, and not by loading the page again: everyone who
 * waits would do that in the same moment, through our web server, which the API takes for a single visitor.
 */
export const useEvent = (storeSlug: string, loaded: EventDetails) => {
  const [event, setEvent] = useState(loaded);
  const [refetchRequest, setRefetchRequest] = useState<{ withinMs: number } | null>(null);

  useEffect(() => {
    if (!refetchRequest) {
      return;
    }
    let isStopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const fetchAfter = (delay: number) => {
      timer = setTimeout(async () => {
        try {
          const latest = await getEvent(storeSlug, loaded.id);
          if (!isStopped) {
            setEvent(latest);
            setRefetchRequest(null);
          }
        } catch {
          // Until it answers, what is known still holds
          if (!isStopped) {
            fetchAfter(RETRY_MS * (1 + Math.random()));
          }
        }
      }, delay);
    };
    fetchAfter(Math.random() * refetchRequest.withinMs);
    return () => {
      isStopped = true;
      clearTimeout(timer);
    };
  }, [refetchRequest, storeSlug, loaded.id]);

  const refetchEvent = useCallback((withinMs = 0) => setRefetchRequest({ withinMs }), []);
  const markClosed = useCallback(() => {
    setEvent((current) => ({ ...current, status: EVENT_STATUS.CLOSED }));
    refetchEvent(REFETCH_SPREAD_MS);
  }, [refetchEvent]);
  return { event, refetchEvent, markClosed };
};
