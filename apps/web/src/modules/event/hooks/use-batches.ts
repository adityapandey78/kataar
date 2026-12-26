'use client';
import { useEffect, useMemo, useState } from 'react';
import type { AvailabilityState } from '@kataar/shared';
import { clockOffset } from '@/common/hooks/use-server-time';
import type { EventDetails } from '@/common/types/event';
import { findNextPriceChange, withCurrentBatches } from '@/modules/event/helpers/batches';

/** A browser takes a longer time for none at all. */
const LONGEST_TIMER_MS = 2 ** 31 - 1;
/** Of the whole tab: the browser's Back brings a page with a `now` from long ago, and by that clock a batch that is over would still sell. */
let serverOffset = -Infinity;

/** By the server's clock. The page is drawn again when a price changes, and not every second. `availability`: which batches have no ticket left, once known. */
export const useBatches = (
  loaded: EventDetails,
  { availability, live }: { availability: AvailabilityState | null; live: boolean | null },
): { event: EventDetails; pricedAt: number } => {
  const [lastChangeAt, setLastChangeAt] = useState(() => Date.parse(loaded.now));
  const pricedAt = Math.max(lastChangeAt, Date.parse(loaded.now));
  useEffect(() => {
    // Every answer is a little old when it arrives, so the quickest one is right
    serverOffset = Math.max(serverOffset, clockOffset(loaded.now));
  }, [loaded.now]);
  const nextChangeAt = findNextPriceChange(loaded, pricedAt);
  useEffect(() => {
    if (nextChangeAt === null) {
      return;
    }
    const serverNow = () => Date.now() + serverOffset;
    const timer = setTimeout(
      () => setLastChangeAt(serverNow()),
      Math.min(nextChangeAt - serverNow(), LONGEST_TIMER_MS),
    );
    return () => clearTimeout(timer);
  }, [nextChangeAt, lastChangeAt]);
  const fullBatches = availability?.fullBatches ?? null;
  return {
    event: useMemo(
      () => withCurrentBatches(loaded, pricedAt, fullBatches, live !== false),
      [loaded, pricedAt, fullBatches, live],
    ),
    pricedAt,
  };
};
