import {
  BATCH_CHANGE,
  BATCH_ERROR,
  type BatchChange,
  hasOpenedOnline,
  salesEndOf,
  type TicketBatch,
} from '@kataar/shared';
import { DomainError } from '@/common/errors/domain-error.js';
import type { EventTimes, SectionLimit } from '@/modules/catalog/domain/event-rules.js';

/** Between them online sales run. */
export interface SalesTimes {
  opensAt: Date;
  endsAt: Date;
}

/**
 * One after the other, never for less than the one before, and the last one sells the rest at the price of its type. `changes`: what of each can still change, once they
 * are on sale. Left out: all of all. Nobody is asked for other times of a batch that has opened, also when sales end sooner than it was to (`assertBatchesFollow`).
 */
export const validateBatches = (
  type: { name: string; priceMinor: number },
  batches: TicketBatch[],
  sales: SalesTimes,
  changes: BatchChange[] = [],
): void => {
  const last = batches.at(-1);
  if (!last) {
    return;
  }
  if (new Set(batches.map(({ name }) => name.toLowerCase())).size < batches.length) {
    throw new DomainError(
      BATCH_ERROR.DUPLICATE_NAME,
      `Two batches of "${type.name}" have the same name. Buyers have to tell them apart.`,
    );
  }
  for (const [index, batch] of batches.entries()) {
    const { name, priceMinor } = batch;
    if (!Number.isSafeInteger(priceMinor) || priceMinor < 0) {
      throw new DomainError(
        BATCH_ERROR.INVALID_PRICE,
        `"${name}" needs a whole, non-negative price in minor units`,
      );
    }
    if (priceMinor < (batches[index - 1]?.priceMinor ?? 0)) {
      throw new DomainError(
        BATCH_ERROR.PRICE_FALLS,
        `"${name}" costs less than the batch before it. Whoever buys first never pays more than those who wait.`,
      );
    }
    if (batch !== last && batch.endsAt === null && batch.quantity === null) {
      throw new DomainError(
        BATCH_ERROR.NEVER_OVER,
        `"${name}" needs an end or a number of tickets, or the next batch never opens.`,
      );
    }
    const mayChange = changes[index] ?? BATCH_CHANGE.ALL;
    if (mayChange === BATCH_CHANGE.NOTHING) {
      continue;
    }
    // One with a number can sell out long before its end. And the times of one that is on sale may not stand in the way of one that has only its own left to change
    const ahead = batches
      .slice(0, index)
      .filter(
        ({ quantity }, before) =>
          !hasOpenedOnline(changes[before] ?? BATCH_CHANGE.ALL) ||
          (quantity === null && mayChange === BATCH_CHANGE.ALL),
      );
    assertInTime(batch, ahead);
    if (endsBeforeSales(batch, sales)) {
      throw new DomainError(
        BATCH_ERROR.ENDS_BEFORE_SALES,
        `"${name}" of "${type.name}" ends before sales open, so nobody could buy it. Give it a later end first.`,
        { batch: name, ticketType: type.name },
      );
    }
    if (isAfter(batch, sales.endsAt)) {
      throw new DomainError(
        BATCH_ERROR.AFTER_SALES,
        `"${name}" goes on after online sales have ended. Choose earlier times.`,
        { batch: name, ticketType: type.name },
      );
    }
  }
  if (last.endsAt !== null) {
    throw new DomainError(
      BATCH_ERROR.LAST_ENDS,
      `"${last.name}" is the last batch, so it sells what is left and has no end.`,
    );
  }
  if (last.quantity !== null) {
    throw new DomainError(
      BATCH_ERROR.LAST_HAS_NUMBER,
      `"${last.name}" is the last batch, so it sells what is left and has no number.`,
    );
  }
  if (last.priceMinor !== type.priceMinor) {
    throw new DomainError(
      BATCH_ERROR.LAST_PRICE,
      `The price of "${type.name}" is that of its last batch. Send the same for both.`,
    );
  }
};

/** The rules of `validateBatches` for all types of a draft, at this moment: what was right when somebody typed it, or copied it to another date, may be over by now. */
export const assertBatchesFit = (
  types: { name: string; priceMinor: number; batches: TicketBatch[] }[],
  times: EventTimes,
  now: Date,
): void => {
  const { salesOpenAt } = times;
  const sales = {
    opensAt: salesOpenAt && salesOpenAt > now ? salesOpenAt : now,
    endsAt: salesEndOf(times),
  };
  for (const type of types) {
    validateBatches(type, type.batches, sales);
  }
};

/**
 * For an event on sale whose online sales end at another time than they did. Buyers have read when each batch opens and ends, so those times stay. A batch that has not
 * opened online has to fit as it did on publishing, also one that the door has sold tickets of: its organizer changes it first, or nobody would ever see its price. One
 * that has opened cannot be changed any more. It is in nobody's way, and sells until sales end.
 */
export const assertBatchesFollow = (
  unopened: (Pick<TicketBatch, 'name' | 'opensAt' | 'endsAt'> & { ticketType: string })[],
  { salesEndAt, isPass }: { salesEndAt: Date; isPass: boolean },
  now: Date,
): void => {
  if (salesEndAt <= now) {
    return;
  } // nothing is sold any more, whatever the batches say
  const late = unopened.find((batch) => isAfter(batch, salesEndAt));
  if (!late) {
    return;
  }
  const { name, ticketType } = late;
  const tickets = `"${ticketType}"${isPass ? ' of the pass for all dates' : ''}`;
  throw new DomainError(
    BATCH_ERROR.CANNOT_FOLLOW,
    `Online sales would end before the batch "${name}" of ${tickets} has opened or ended. Change that batch first, or choose a later date.`,
    { batch: name, ticketType, isPass },
  );
};

/** The batches of an event on sale end after this moment. Only one that buyers can have now may end at once, and only when somebody says so. */
export const assertEndsToCome = (
  batches: TicketBatch[],
  { changes, endNow, now }: { changes: BatchChange[]; endNow: boolean[]; now: Date },
): void => {
  for (const [index, { name, endsAt }] of batches.entries()) {
    const change = changes[index]!;
    const endsNow = endNow[index]!;
    const isOnSale = change === BATCH_CHANGE.QUANTITY_AND_END;
    if (endsNow && !isOnSale) {
      throw new DomainError(
        BATCH_ERROR.NOT_ON_SALE,
        `"${name}" is not on sale, so it cannot end now.`,
        { batch: name },
      );
    }
    if (endsNow || change === BATCH_CHANGE.NOTHING || endsAt === null || endsAt > now) {
      continue;
    }
    if (isOnSale) {
      throw new DomainError(
        BATCH_ERROR.END_HAS_PASSED,
        `The new end of "${name}" has passed already. Choose a later one, or end it now.`,
        { batch: name },
      );
    }
    throw new DomainError(
      BATCH_ERROR.OVER_BEFORE_IT_OPENS,
      `"${name}" would be over before it opens. Choose a later end.`,
      { batch: name },
    );
  }
};

/** Something is left for the last batch, or nobody ever sees its price. `limits`: the sections that sell fewer places than they have. */
export const assertFewerThanPlaces = (
  type: { name: string; sectionIds: string[] },
  batches: TicketBatch[],
  sections: { id: string; capacity: number }[],
  limits: SectionLimit[],
): void => {
  const placesOf = new Map([
    ...sections.map(({ id, capacity }) => [id, capacity] as const),
    ...limits.map(({ sectionId, places }) => [sectionId, places] as const),
  ]);
  const places = type.sectionIds.reduce((sum, id) => sum + placesOf.get(id)!, 0);
  const counted = batches.reduce((sum, { quantity }) => sum + (quantity ?? 0), 0);
  if (counted > 0 && counted >= places) {
    throw new DomainError(
      BATCH_ERROR.TOO_MANY,
      `The batches of "${type.name}" have ${counted} tickets, and there are ${places} places. Leave some for the last batch.`,
      { places },
    );
  }
};

/** Nothing that can never sell: over before it opens, or before what comes ahead of it. */
const assertInTime = ({ name, opensAt, endsAt }: TicketBatch, before: TicketBatch[]): void => {
  const openings = before.flatMap((batch) => batch.opensAt ?? []);
  if (opensAt && openings.some((earlier) => earlier >= opensAt)) {
    throw new DomainError(
      BATCH_ERROR.OUT_OF_ORDER,
      `"${name}" opens before the batch ahead of it. Batches open one after the other.`,
      { batch: name },
    );
  }
  const mustBePast = [
    ...openings,
    ...before.flatMap((batch) => batch.endsAt ?? []),
    ...(opensAt ? [opensAt] : []),
  ];
  if (endsAt && mustBePast.some((earlier) => earlier >= endsAt)) {
    throw new DomainError(
      BATCH_ERROR.OVER_BEFORE_IT_OPENS,
      `"${name}" would be over before it opens. Choose a later end.`,
      { batch: name },
    );
  }
};

const endsBeforeSales = ({ endsAt }: TicketBatch, sales: SalesTimes) =>
  endsAt !== null && endsAt <= sales.opensAt;
const isAfter = ({ opensAt, endsAt }: Pick<TicketBatch, 'opensAt' | 'endsAt'>, salesEndAt: Date) =>
  [opensAt, endsAt].some((at) => at && at >= salesEndAt);
