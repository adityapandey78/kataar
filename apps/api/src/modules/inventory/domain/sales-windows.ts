import { SECOND_MS } from '@kataar/shared';
import type {
  BatchSchedule,
  CountedBatch,
  Opening,
  SalesWindow,
} from '@/modules/inventory/types/domain.js';

/** A pause this short is none. The gate hears of an opening up to two seconds late, and takes back a draw only while it is more than five away (`CLOCKS_APART_MS`). */
const SHORT_PAUSE_MS = 10_000;

/**
 * When an event sells something, by the batches of each of its ticket types. Each window begins where nothing was on sale, so
 * it is an opening of its own, for the waiting room too.
 */
export const salesWindowsOf = (
  salesOpenAt: Date | null,
  types: BatchSchedule[][],
): SalesWindow[] => {
  const opening = salesOpenAt?.getTime() ?? -Infinity;
  const windowsOfTypes = types.flatMap((batches) =>
    batches.length === 0 ? [{ from: opening, to: Infinity }] : windowsOfBatches(opening, batches),
  );
  const joined: SalesWindow[] = [];
  for (const window of windowsOfTypes.toSorted((a, b) => a.from - b.from)) {
    const last = joined.at(-1);
    if (last && window.from <= last.to + SHORT_PAUSE_MS) {
      last.to = Math.max(last.to, window.to);
    } else {
      joined.push({ ...window });
    }
  }
  return joined;
};

const windowsOfBatches = (opening: number, batches: BatchSchedule[]): SalesWindow[] => {
  let earliestStart = opening;
  return batches.flatMap(({ opensAt, endsAt, fullAt }) => {
    const window = {
      from: Math.max(earliestStart, opensAt?.getTime() ?? earliestStart),
      to: Math.min(endsAt?.getTime() ?? Infinity, fullAt?.getTime() ?? Infinity),
    };
    earliestStart = Math.max(earliestStart, window.to);
    return window.to > window.from ? [window] : [];
  });
};

/**
 * The opening that counts now, for the waiting room and for whoever wants to hold tickets: of the window we are in, or of the next one. While somebody holds
 * tickets of a full batch it is not over, and whoever waits for them keeps their place. That ends one hold time before the next opening: the draw for
 * that one has to be made, and what is held now can be paid for until then.
 */
export const currentOpening = (
  salesOpenAt: Date | null,
  types: CountedBatch[][],
  now: Date,
  holdMs: number,
): Opening => {
  const opening = openingAt(salesWindowsOf(salesOpenAt, types), now);
  if (opening.at === null || opening.at.getTime() <= now.getTime() + holdMs) {
    return opening;
  }
  const typesWithHeldOpen = types.map((batches) =>
    batches.map((batch) => (batch.isHeld ? { ...batch, fullAt: null } : batch)),
  );
  return openingAt(salesWindowsOf(salesOpenAt, typesWithHeldOpen), now);
};

/**
 * The opening that a turn in the waiting room has to be from. While nothing is on sale the next opening does not count yet: buyers
 * hear that they have to wait for it, and not that they need another turn.
 */
export const openingForAdmission = (
  { salesOpenAt, holdTtlSeconds }: { salesOpenAt: Date | null; holdTtlSeconds: number },
  types: CountedBatch[][],
  now: Date,
): Date | null => {
  if (types.length === 0) {
    return salesOpenAt;
  }
  const { at } = currentOpening(salesOpenAt, types, now, holdTtlSeconds * SECOND_MS);
  const isStillToCome = at !== null && at > now;
  return isStillToCome ? salesOpenAt : at;
};

const openingAt = (windows: SalesWindow[], now: Date): Opening => {
  const index = windows.findIndex(({ to }) => to > now.getTime());
  const { from } = windows[index]!; // the last batch of a type is never over
  return { at: from === -Infinity ? null : new Date(from), isFirst: index === 0 };
};
