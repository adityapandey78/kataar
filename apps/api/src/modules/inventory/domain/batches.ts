import {
  BATCH_CHANGE,
  BATCH_OVER_REASON,
  type BatchChange,
  type BatchTimes as Times,
  HOLD_ERROR,
  isBatchOpen,
  isBatchOver,
  type PriceChange,
} from '@kataar/shared';
import { ConflictError } from '@/common/errors/domain-error.js';

export interface BatchTimes {
  /** Null: as soon as the one before is over. */
  opensAt: Date | null;
  /** Null for the last one. */
  endsAt: Date | null;
  /** Since when its tickets are gone. Null while there are some. */
  fullAt: Date | null;
}

export interface Batch extends BatchTimes {
  id: string;
  name: string;
  priceMinor: number;
  /** Null: no number. Always null for the last one. */
  quantity: number | null;
  soldOut: boolean;
  /** Some of its tickets are in holds that ran out and were not given back yet. */
  hasLapsed: boolean;
  /** It is full, and some of its tickets are only held. */
  isHeld: boolean;
}

export type OverBatch = PriceChange['over'][number];

/**
 * Buyers wait until a batch opens. At the door the organizer sells whenever they want, before sales open and between two batches too, at the price of what comes next.
 * `over` are the batches before it.
 */
export const assertBuyersCanHave = (
  { opensAt }: BatchTimes,
  over: OverBatch[],
  now: Date,
): void => {
  if (isBatchOpen({ opensAt }, now)) {
    return;
  }
  const some = over.find(({ left }) => left > 0);
  if (some) {
    throw new ConflictError(
      HOLD_ERROR.TOO_FEW_IN_BATCH,
      `There are not that many tickets of "${some.name}" left for one order. Nothing is held yet. Choose fewer, or wait for the next ones.`,
      { batchId: some.id, left: some.left, opensAt },
    );
  }
  throw new ConflictError(
    HOLD_ERROR.BETWEEN_BATCHES,
    'Nothing is on sale at the moment. The next tickets open a little later.',
    { opensAt },
  );
};

/**
 * The batch that a type sells from at best, by what one look at the batches says, and those before it. Nothing is locked for it, and it never costs more than what is
 * taken in the end. `isLastTry`: tickets in holds that ran out were taken back already, as far as that worked.
 */
export const bestBatch = (
  batches: Batch[],
  { now, isLastTry }: { now: Date; isLastTry: boolean },
): { batch: Batch; over: OverBatch[] } => {
  const from = batches.findIndex(
    (batch) =>
      !isBatchOver({ ...batch, soldOut: batch.soldOut && (isLastTry || !batch.hasLapsed) }, now),
  );
  const over = batches.slice(0, from).map((batch): OverBatch => ({
    id: batch.id,
    name: batch.name,
    because: hasEnded(batch, now) ? BATCH_OVER_REASON.ENDED : BATCH_OVER_REASON.SOLD_OUT,
    left: 0,
  }));
  return { batch: batches[from]!, over };
};

/** Nobody pays more than they have seen without being asked. Who sends no total takes what it costs. */
export const assertPriceSeen = (
  expectedTotalMinor: number | undefined,
  change: PriceChange,
): void => {
  if (expectedTotalMinor === undefined || change.totalMinor <= expectedTotalMinor) {
    return;
  }
  throw new ConflictError(
    HOLD_ERROR.PRICE_CHANGED,
    'These tickets cost more now than when you looked. Nothing is held yet. See the new total, then choose again.',
    { ...change },
  );
};

const hasEnded = (batch: Times, now: Date) => isBatchOver({ ...batch, soldOut: false }, now);

interface SoldBatch extends Times {
  isTaken: boolean;
  /** Somebody has it from online, and not only from the door. */
  hasBuyers: boolean;
}

/** What of each batch of a ticket type can still change (`BATCH_CHANGES`). `batches` are in the order they sell. */
export const changesOf = (
  batches: readonly SoldBatch[],
  salesOpenAt: Date | null,
  now: Date,
): BatchChange[] => {
  const hasStarted = batches.map(
    (batch, index) => batch.hasBuyers || hasBeenOnSale(batches, index, salesOpenAt, now),
  );
  const lastThatStays = batches.findLastIndex((batch, index) => batch.isTaken || hasStarted[index]);

  return batches.map((batch, index) => {
    if (hasStarted[index]) {
      const isLast = index === batches.length - 1;
      return isLast || isBatchOver(batch, now)
        ? BATCH_CHANGE.NOTHING
        : BATCH_CHANGE.QUANTITY_AND_END;
    }
    return index <= lastThatStays ? BATCH_CHANGE.TIMES : BATCH_CHANGE.ALL;
  });
};

/** Only the clock opens a batch online. The door sells before that, and may even empty it. */
const hasBeenOnSale = (
  batches: readonly SoldBatch[],
  index: number,
  salesOpenAt: Date | null,
  now: Date,
): boolean => {
  if (!isBatchOpen({ opensAt: salesOpenAt }, now)) {
    return false;
  }
  const batch = batches[index]!;
  if (hasEnded(batch, now)) {
    return true;
  }
  return (
    isBatchOpen(batch, now) && batches.slice(0, index).every((earlier) => isBatchOver(earlier, now))
  );
};

/** How many tickets of a type buyers can have at this moment: of the open batch, and of those that follow it without a wait. */
export const openTickets = (
  batches: Batch[],
  freeIn: (batch: Batch) => number,
  now: Date,
): number => {
  let tickets = 0;
  for (const batch of batches) {
    if (isBatchOver(batch, now)) {
      continue;
    }
    if (!isBatchOpen(batch, now)) {
      return tickets;
    }
    if (batch.quantity === null) {
      return Infinity;
    }
    tickets += freeIn(batch);
  }
  return batches.length === 0 ? Infinity : tickets;
};
