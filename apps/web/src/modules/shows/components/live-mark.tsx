'use client';
import { useEffect, useEffectEvent, useRef } from 'react';
import { Connection } from '@/common/components/connection';
import { useLiveAvailability } from '@/common/hooks/use-live-availability';

/** Counting a house is work for the database, so however fast seats go, it is asked no more often than this. */
const MIN_REFRESH_GAP_MS = 3_000;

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
  const ringTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastRingAt = useRef(0);
  // Only a change of the seats rings, and not a page that is drawn again
  const ring = useEffectEvent(onRing);

  useEffect(() => {
    if (!availability || ringTimer.current) {
      return;
    }
    ringTimer.current = setTimeout(
      () => {
        ringTimer.current = undefined;
        lastRingAt.current = Date.now();
        ring();
      },
      Math.max(0, lastRingAt.current + MIN_REFRESH_GAP_MS - Date.now()),
    );
  }, [availability]);
  useEffect(
    () => () => {
      clearTimeout(ringTimer.current);
      ringTimer.current = undefined;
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
