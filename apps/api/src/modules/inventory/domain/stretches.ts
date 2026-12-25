import type { BatchTimes } from '@/modules/inventory/domain/batches.js';

/** A pause this short is none. The gate hears of an opening up to two seconds late, and takes back a draw only while it is more than five away (`CLOCKS_APART_MS`). */
const SHORT_PAUSE_MS = 10_000;

/** A time in which at least one ticket type is on sale. In milliseconds: the first can begin before all time, and the last has no end. */
interface Stretch {
  from: number;
  to: number;
}

/**
 * When an event sells something, by the batches of each of its ticket types. Each stretch begins where nothing was on sale, so
 * it is an opening of its own, for the waiting room too.
 */
export const stretchesOf = (salesOpenAt: Date | null, types: BatchTimes[][]): Stretch[] => {
  const opening = salesOpenAt?.getTime() ?? -Infinity;
  const each = types.flatMap((batches) =>
    batches.length === 0 ? [{ from: opening, to: Infinity }] : ofBatches(opening, batches),
  );
  const joined: Stretch[] = [];
  for (const stretch of each.toSorted((a, b) => a.from - b.from)) {
    const last = joined.at(-1);
    if (last && stretch.from <= last.to + SHORT_PAUSE_MS) {
      last.to = Math.max(last.to, stretch.to);
    } else {
      joined.push({ ...stretch });
    }
  }
  return joined;
};

const ofBatches = (opening: number, batches: BatchTimes[]): Stretch[] => {
  let from = opening;
  return batches.flatMap(({ opensAt, endsAt, fullAt }) => {
    const stretch = {
      from: Math.max(from, opensAt?.getTime() ?? from),
      to: Math.min(endsAt?.getTime() ?? Infinity, fullAt?.getTime() ?? Infinity),
    };
    from = Math.max(from, stretch.to);
    return stretch.to > stretch.from ? [stretch] : [];
  });
};

export interface CountedBatch extends BatchTimes {
  /** Somebody holds tickets of it, which can come back. Asked only of one that is full. */
  isHeld: boolean;
}

interface Opening {
  /** Null: since the event is on sale. */
  at: Date | null;
  /** Nobody can have bought before it. */
  isFirst: boolean;
}

/**
 * The opening that counts now, for the waiting room and for whoever wants to hold tickets: of the stretch we are in, or of the next one. While somebody holds
 * tickets of a full batch it is not over, and whoever waits for them keeps their place. That ends one hold time before the next opening: the draw for
 * that one has to be made, and what is held now can be paid for until then.
 */
export const openingAt = (
  salesOpenAt: Date | null,
  types: CountedBatch[][],
  now: Date,
  holdMs: number,
): Opening => {
  const next = openingOf(stretchesOf(salesOpenAt, types), now);
  if (next.at === null || next.at.getTime() <= now.getTime() + holdMs) {
    return next;
  }
  const withHeld = types.map((batches) =>
    batches.map((batch) => (batch.isHeld ? { ...batch, fullAt: null } : batch)),
  );
  return openingOf(stretchesOf(salesOpenAt, withHeld), now);
};

const openingOf = (all: Stretch[], now: Date): Opening => {
  const index = all.findIndex(({ to }) => to > now.getTime());
  const { from } = all[index]!; // the last batch of a type is never over
  return { at: from === -Infinity ? null : new Date(from), isFirst: index === 0 };
};
