'use client';
import { useEffect, useState } from 'react';
import { applyDelta, type AvailabilityState, type LiveMessages } from '@kataar/shared';
import { fromSnapshot } from '@/common/helpers/availability';
import { apiUrl } from '@/common/services/api';

/** Before asking again after an error answer; doubled at random, so viewers do not all return at once. */
const RETRY_MS = 3_000;

/** Follows an event's live availability while `running`. `live` is null until the first answer. After a dropped connection the last state stays, with `live` false. */
export const useLiveAvailability = (
  storeSlug: string,
  eventId: string,
  running = true,
): { availability: AvailabilityState | null; live: boolean | null } => {
  const [availability, setAvailability] = useState<AvailabilityState | null>(null);
  const [live, setLive] = useState<boolean | null>(null);

  useEffect(() => {
    if (!running) {
      return;
    }
    let source: EventSource;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const open = () => {
      source = new EventSource(`${apiUrl}/v1/store/${storeSlug}/events/${eventId}/live`);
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
        if (source.readyState === EventSource.CLOSED) {
          retry = setTimeout(open, RETRY_MS + Math.random() * RETRY_MS);
        }
      });
    };
    open();
    return () => {
      clearTimeout(retry);
      source.close();
      setLive(null);
    };
  }, [storeSlug, eventId, running]);

  return { availability, live };
};
