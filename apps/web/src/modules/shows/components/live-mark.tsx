'use client';
import { useEffect, useEffectEvent, useRef } from 'react';
import { Connection } from '@/common/components/connection';
import { useLiveAvailability } from '@/common/hooks/use-live-availability';

/** Counting a house is work for the database, so however fast seats go, it is asked no more often than this. */
const PAUSE_MS = 3_000;

/** Says whether news still arrives, and rings when a seat changed. What changed is for the page to ask. */
export const LiveMark = ({
  slug,
  eventId,
  onRing,
}: {
  slug: string;
  eventId: string;
  onRing(): unknown;
}) => {
  const { availability, live } = useLiveAvailability(slug, eventId);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const rangAt = useRef(0);
  // Only a change of the seats rings, and not a page that is drawn again
  const ring = useEffectEvent(onRing);

  useEffect(() => {
    if (!availability || timer.current) {
      return;
    }
    timer.current = setTimeout(
      () => {
        timer.current = undefined;
        rangAt.current = Date.now();
        ring();
      },
      Math.max(0, rangAt.current + PAUSE_MS - Date.now()),
    );
  }, [availability]);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      timer.current = undefined;
    },
    [],
  );

  if (live !== null) {
    return <Connection live={live} />;
  }
  // Its place, or the links after it would jump once the first news is there
  return (
    <span className="invisible">
      <Connection live />
    </span>
  );
};
