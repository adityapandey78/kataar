'use client';
import { useEffect, useMemo, useState } from 'react';
import type { AvailabilityState } from '@kataar/shared';
import { clockOffset } from '@/common/hooks/use-server-time';
import type { EventDetails } from '@/common/types/event';
import { atThisMoment, nextChange } from '@/modules/event/helpers/batches';

/** A browser takes a longer time for none at all. */
const LONGEST_TIMER_MS = 2 ** 31 - 1;
/** Of the whole tab: the browser's Back brings a page with a `now` from long ago, and by that clock a batch that is over would still sell. */
let offset = -Infinity;

/** The event as it sells now, by the server's clock. The page is drawn again when a price changes, and not every second. `availability`: which batches have no ticket left, once that is known. */
export const useBatches = (
  known: EventDetails,
  { availability, live }: { availability: AvailabilityState | null; live: boolean | null },
): { event: EventDetails; at: number } => {
  const [looked, setLooked] = useState(() => Date.parse(known.now));
  const at = Math.max(looked, Date.parse(known.now));
  useEffect(() => {
    // Every answer is a little old when it arrives, so the quickest one is right
    offset = Math.max(offset, clockOffset(known.now));
  }, [known.now]);
  const next = nextChange(known, at);
  useEffect(() => {
    if (next === null) {
      return;
    }
    const time = () => Date.now() + offset;
    const timer = setTimeout(() => setLooked(time()), Math.min(next - time(), LONGEST_TIMER_MS));
    return () => clearTimeout(timer);
  }, [next, looked]);
  const full = availability?.fullBatches ?? null;
  return {
    event: useMemo(() => atThisMoment(known, at, full, live !== false), [known, at, full, live]),
    at,
  };
};
