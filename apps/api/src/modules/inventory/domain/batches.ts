import {
  BATCH_CHANGE,
  BATCH_ERROR,
  BATCH_OVER_REASON,
  type BatchChange,
  type BatchTimes,
  HOLD_ERROR,
  isBatchOpen,
  isBatchOver,
  type PriceChange,
  type TicketBatch,
} from '@kataar/shared';
import { ConflictError } from '@/common/errors/domain-error.js';
import { isSameMoment } from '@/common/helpers/dates.js';
import type {
  Batch,
  BatchSchedule,
  ChangeableBatch,
  SkippedBatch,
  SoldBatch,
} from '@/modules/inventory/types/domain.js';

/** Only for buyers. At the door the organizer sells whenever they want, before sales open and between two batches too, at the price of what comes next. */
export const assertBatchOpenToBuyers = (
  { opensAt }: BatchSchedule,
  skippedBatches: SkippedBatch[],
  now: Date,
): void => {
  if (isBatchOpen({ opensAt }, now)) {
    return;
  }
  const almostEmpty = skippedBatches.find(({ left }) => left > 0);
  if (almostEmpty) {
    throw new ConflictError(
      HOLD_ERROR.TOO_FEW_IN_BATCH,
      `There are not that many tickets of "${almostEmpty.name}" left for one order. Nothing is held yet. Choose fewer, or wait for the next ones.`,
      { batchId: almostEmpty.id, left: almostEmpty.left, opensAt },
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
export const findBestBatch = (
  batches: Batch[],
  { now, isLastTry }: { now: Date; isLastTry: boolean },
): { batch: Batch; skippedBatches: SkippedBatch[] } => {
  const bestIndex = batches.findIndex((batch) => {
    const mayGetTicketsBack = batch.hasLapsed && !isLastTry;
    return !isBatchOver({ ...batch, soldOut: batch.soldOut && !mayGetTicketsBack }, now);
  });
  const skippedBatches = batches.slice(0, bestIndex).map((batch): SkippedBatch => ({
    id: batch.id,
    name: batch.name,
    because: hasEnded(batch, now) ? BATCH_OVER_REASON.ENDED : BATCH_OVER_REASON.SOLD_OUT,
    left: 0,
  }));
  return { batch: batches[bestIndex]!, skippedBatches };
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

/** By its time, whatever it has left. */
export const hasEnded = (batch: BatchTimes, now: Date) =>
  isBatchOver({ ...batch, soldOut: false }, now);

/** What of each batch of a ticket type can still change (`BATCH_CHANGE`). `batches` are in the order they sell. */
export const findChangeableParts = (
  batches: readonly SoldBatch[],
  salesOpenAt: Date | null,
  now: Date,
): BatchChange[] => {
  const hasStarted = batches.map(
    (batch, index) => batch.hasBuyers || hasBeenOnSale(batches, index, salesOpenAt, now),
  );
  const lastKeptIndex = batches.findLastIndex((batch, index) => batch.isTaken || hasStarted[index]);

  return batches.map((batch, index) => {
    if (!hasStarted[index]) {
      return index <= lastKeptIndex ? BATCH_CHANGE.TIMES : BATCH_CHANGE.ALL;
    }
    const isLast = index === batches.length - 1;
    return isLast || isBatchOver(batch, now) ? BATCH_CHANGE.NOTHING : BATCH_CHANGE.QUANTITY_AND_END;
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
  const areEarlierOver = batches.slice(0, index).every((earlier) => isBatchOver(earlier, now));
  return isBatchOpen(batch, now) && areEarlierOver;
};

/** Refuses a change of what buyers already know about a batch. `requested` is what is to stand in its place, if anything is. */
export const assertKeepsWhatBuyersKnow = (
  saved: ChangeableBatch,
  requested: TicketBatch | undefined,
): void => {
  const batch = saved.name;
  const isSameOffer =
    requested !== undefined &&
    saved.name === requested.name &&
    saved.priceMinor === requested.priceMinor;
  const isSameQuantity = saved.quantity === requested?.quantity;
  const isSameOpening = requested !== undefined && isSameMoment(saved.opensAt, requested.opensAt);
  const isSameEnd = requested !== undefined && isSameMoment(saved.endsAt, requested.endsAt);

  switch (saved.mayChange) {
    case BATCH_CHANGE.ALL:
      return;
    case BATCH_CHANGE.TIMES:
      if (isSameOffer && isSameQuantity) {
        return;
      }
      throw new ConflictError(
        BATCH_ERROR.ALREADY_SOLD,
        `Only the times of "${batch}" can change. Its name, price, number and place in the list stay, because somebody has tickets of it or of a batch after it, or one after it is over.`,
        { batch },
      );
    case BATCH_CHANGE.QUANTITY_AND_END: {
      const hadNumber = saved.quantity !== null;
      const hasNumber = requested?.quantity !== null;
      if (isSameOffer && isSameOpening && hadNumber === hasNumber) {
        return;
      }
      const canChange = hadNumber ? 'its number of tickets and its end' : 'its end';
      throw new ConflictError(
        BATCH_ERROR.ALREADY_OPEN,
        `"${batch}" is on sale, so only ${canChange} can change. Look at the batches again.`,
        { batch },
      );
    }
    case BATCH_CHANGE.NOTHING:
      if (isSameOffer && isSameQuantity && isSameOpening && isSameEnd) {
        return;
      }
      throw new ConflictError(
        BATCH_ERROR.ALREADY_OPEN,
        `"${batch}" has opened or ended already, so it stays as it is. Look at the batches again.`,
        { batch },
      );
  }
};

/**
 * What of each batch is new and has to be looked at. An end that was fine when it was typed may be after the end of sales by now, and
 * nobody is asked for another one unless they change it. `assertKeepsWhatBuyersKnow` comes before.
 */
export const changesToCheck = (
  savedBatches: ChangeableBatch[],
  requestedBatches: TicketBatch[],
): BatchChange[] =>
  savedBatches.map(({ mayChange, endsAt }, index) => {
    if (mayChange !== BATCH_CHANGE.QUANTITY_AND_END) {
      return mayChange;
    }
    const isSameEnd = isSameMoment(endsAt, requestedBatches[index]!.endsAt);
    return isSameEnd ? BATCH_CHANGE.NOTHING : mayChange;
  });

/** How many tickets of a type buyers can have at this moment: of the open batch, and of those that follow it without a wait. No limit for a type without batches. */
export const countOpenTickets = (
  batches: Batch[],
  countFreeIn: (batch: Batch) => number,
  now: Date,
): number => {
  if (batches.length === 0) {
    return Infinity;
  }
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
    tickets += countFreeIn(batch);
  }
  return tickets;
};
