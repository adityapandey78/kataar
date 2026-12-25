'use client';
import { useEvery } from '@/common/hooks/use-every';
import { useServerClock } from '@/common/hooks/use-server-time';
import type { EventDetails } from '@/common/types/event';

const ASK_MS = 60_000;

interface Options {
  /** Not for an event with a waiting room: its gate says when it opens. */
  running: boolean;
  lookAgain(withinMs: number): void;
}

/** When sales open, or the next batch does, for a page that stands open until then: the organizer may move it. Null while something is on sale. */
export const useOpening = (
  { salesOpenAt, nextTicketsAt, now: serverNow }: EventDetails,
  { running, lookAgain }: Options,
): { opensAt: string | null; now: number } => {
  const now = useServerClock(serverNow, running && (salesOpenAt ?? nextTicketsAt) !== null);
  const opensAt =
    (running && [salesOpenAt, nextTicketsAt].find((time) => time && now < Date.parse(time))) ||
    null;
  useEvery(ASK_MS, opensAt !== null, () => lookAgain(ASK_MS / 4));
  return { opensAt, now };
};
