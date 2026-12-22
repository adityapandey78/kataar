'use client';
import { useEffect, useState } from 'react';
import { apiUrl } from './api';
import { type Availability, type DeltaMessage, fromSnapshot, type SnapshotMessage, withDelta } from './availability';

const RETRY_MS = 3_000;

/** Follows an event's live availability. After a dropped connection the last state stays, with `live` false. */
export function useLiveAvailability(storeSlug: string, eventId: string): { availability: Availability | null; live: boolean } {
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    let source: EventSource;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const open = () => {
      source = new EventSource(`${apiUrl}/v1/store/${storeSlug}/events/${eventId}/live`);
      source.addEventListener('snapshot', (event) => {
        setAvailability(fromSnapshot(JSON.parse(event.data) as SnapshotMessage));
        setLive(true);
      });
      source.addEventListener('delta', (event) => {
        const delta = JSON.parse(event.data) as DeltaMessage;
        setAvailability((current) => current && withDelta(current, delta));
      });
      source.addEventListener('error', () => {
        setLive(false);
        // The browser reconnects after a dropped connection, but gives up after an error answer (an instance full or restarting).
        if (source.readyState === EventSource.CLOSED) retry = setTimeout(open, RETRY_MS + Math.random() * RETRY_MS);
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
