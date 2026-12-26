'use client';
import { MINUTE_MS } from '@kataar/shared';
import { useInterval } from '@/common/hooks/use-interval';
import { useServerClock } from '@/common/hooks/use-server-time';
import type { EventDetails } from '@/common/types/event';
import type { UseOpeningOptions } from '@/modules/event/types/hooks';

/** When sales open, or the next batch does, for a page that stands open until then: the organizer may move it. Null while something is on sale. */
export const useOpening = (
  { salesOpenAt, nextTicketsAt, now: serverNow }: EventDetails,
  { isRunning, refetchEvent }: UseOpeningOptions,
): { opensAt: string | null; now: number } => {
  const now = useServerClock(serverNow, isRunning && (salesOpenAt ?? nextTicketsAt) !== null);
  const nextOpening = [salesOpenAt, nextTicketsAt].find((time) => time && now < Date.parse(time));
  const opensAt = (isRunning && nextOpening) || null;
  useInterval(MINUTE_MS, opensAt !== null, () => refetchEvent(MINUTE_MS / 4));
  return { opensAt, now };
};
