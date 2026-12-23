'use client';
import { useEffect, useRef } from 'react';
import { useLiveAvailability } from '@/common/hooks/use-live-availability';

/** Counting a house is work for the database, so however fast seats go, it is asked no more often than this. */
const PAUSE_MS = 3_000;

/** Says whether news still arrives, and rings when a seat changed. What changed is for the page to ask. */
export function LiveMark({ slug, eventId, onRing }: { slug: string; eventId: string; onRing(): unknown }) {
  const { availability, live } = useLiveAvailability(slug, eventId);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const rangAt = useRef(0);

  useEffect(() => {
    if (!availability || timer.current) return;
    timer.current = setTimeout(
      () => {
        timer.current = undefined;
        rangAt.current = Date.now();
        onRing();
      },
      Math.max(0, rangAt.current + PAUSE_MS - Date.now()),
    );
  }, [availability, onRing]);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      timer.current = undefined;
    },
    [],
  );

  return (
    <output className={`flex items-center gap-2.5 font-bold ${live ? '' : 'text-alert'}`}>
      <span aria-hidden className={`h-4 w-[3px] ${live ? 'bg-rani' : 'bg-alert opacity-50'}`} />
      {live ? 'Live' : 'Reconnecting'}
    </output>
  );
}
