import { indiaDay, startOfIndiaDay } from '@kataar/shared';
import type { RunningPosition } from '@/modules/discover/types/domain.js';

/** What runs already stands at the end of the day a list begins with, before what begins at midnight. By its start, an exhibition would be on top for weeks. */
export const runningEventsPosition = (from: Date | undefined, now: Date): RunningPosition => {
  const startedBefore = from && from > now ? from : now;
  const nextMidnight = startOfIndiaDay(indiaDay(startedBefore), 1);
  return { startedBefore, standAt: new Date(nextMidnight.getTime() - 1) };
};
