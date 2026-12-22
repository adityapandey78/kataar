'use client';
import { useEffect, useState } from 'react';
import { applyDelta, type AvailabilityState, type LiveMessages } from '@kataar/shared';
import { LIVE_RETRY_MS } from '@/modules/event/constants';
import { fromSnapshot } from '@/modules/event/helpers/availability';
import { liveUrl } from '@/modules/event/services/event-api';

/** Follows an event's live availability. After a dropped connection the last state stays, with `live` false. */
export function useLiveAvailability(storeSlug: string, eventId: string): { availability: AvailabilityState | null; live: boolean } {
  const [availability, setAvailability] = useState<AvailabilityState | null>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    let source: EventSource;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const open = () => {
      source = new EventSource(liveUrl(storeSlug, eventId));
      source.addEventListener('snapshot', (event) => {
        setAvailability(fromSnapshot(JSON.parse(event.data) as LiveMessages['snapshot']));
        setLive(true);
      });
      source.addEventListener('delta', (event) => {
        const delta = JSON.parse(event.data) as LiveMessages['delta'];
        setAvailability((current) => current && applyDelta(current, delta));
      });
      source.addEventListener('error', () => {
        setLive(false);
        // The browser reconnects after a dropped connection, but gives up after an error answer (an instance full or restarting).
        if (source.readyState === EventSource.CLOSED) retry = setTimeout(open, LIVE_RETRY_MS + Math.random() * LIVE_RETRY_MS);
      });
    };
    open();
    return () => {
      clearTimeout(retry);
      source.close();
    };
  }, [storeSlug, eventId]);

  return { availability, live };
}
