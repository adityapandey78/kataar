import { sumBy } from 'es-toolkit';
import {
  BATCH_CHANGE,
  BATCH_ERROR,
  type BatchChange,
  hasOpenedOnline,
  salesEndOf,
  type TicketBatch,
} from '@kataar/shared';
import { DomainError } from '@/common/errors/domain-error.js';
import type { EventTimes, SalesTimes, SectionLimit } from '@/modules/catalog/types/domain.js';

/**
 * One after the other, never for less than the one before, and the last one sells the rest at the price of its type. `changes`: what of each batch can still change once
 * they are on sale; left out, everything. The times of a batch where nothing can change are not checked, also when sales now end sooner than it does.
 */
export const validateBatches = (
  type: { name: string; priceMinor: number },
  batches: TicketBatch[],
  sales: SalesTimes,
  changes: BatchChange[] = [],
): void => {
  const lastBatch = batches.at(-1);
  if (!lastBatch) {
    return;
  }
  assertBatchNamesDiffer(type.name, batches);
  for (const [index, batch] of batches.entries()) {
    assertPriceIsValid(batch);
    assertPriceNotLower(batch, batches[index - 1]);
    if (batch !== lastBatch) {
      assertIsOverAtSomePoint(batch);
    }
    const change = changes[index] ?? BATCH_CHANGE.ALL;
    if (change !== BATCH_CHANGE.NOTHING) {
      assertFollowsBatchesAhead(batch, findBatchesInTheWay(batches, changes, index));
      assertSellsDuringSales(batch, type.name, sales);
    }
  }
  assertSellsTheRest(lastBatch, type);
};

const assertBatchNamesDiffer = (typeName: string, batches: TicketBatch[]): void => {
  const names = new Set(batches.map(({ name }) => name.toLowerCase()));
  if (names.size < batches.length) {
    throw new DomainError(
      BATCH_ERROR.DUPLICATE_NAME,
      `Two batches of "${typeName}" have the same name. Buyers have to tell them apart.`,
    );
  }
};

const assertPriceIsValid = ({ name, priceMinor }: TicketBatch): void => {
  if (!Number.isSafeInteger(priceMinor) || priceMinor < 0) {
    throw new DomainError(
      BATCH_ERROR.INVALID_PRICE,
      `"${name}" needs a whole, non-negative price in minor units`,
    );
  }
};

const assertPriceNotLower = (batch: TicketBatch, batchBefore: TicketBatch | undefined): void => {
  if (batchBefore && batch.priceMinor < batchBefore.priceMinor) {
    throw new DomainError(
      BATCH_ERROR.PRICE_FALLS,
      `"${batch.name}" costs less than the batch before it. Whoever buys first never pays more than those who wait.`,
    );
  }
};

const assertIsOverAtSomePoint = ({ name, endsAt, quantity }: TicketBatch): void => {
  if (endsAt === null && quantity === null) {
    throw new DomainError(
      BATCH_ERROR.NEVER_OVER,
      `"${name}" needs an end or a number of tickets, or the next batch never opens.`,
    );
  }
};

/**
 * The batches ahead whose times this one has to come after. One that has opened is in the way only without a number, because with one it can sell out long before its end,
 * and only of a batch where everything can change: one that has only its own times left to change must not be blocked by it.
 */
const findBatchesInTheWay = (
  batches: TicketBatch[],
  changes: BatchChange[],
  index: number,
): TicketBatch[] => {
  const canChangeAll = (changes[index] ?? BATCH_CHANGE.ALL) === BATCH_CHANGE.ALL;
  return batches.slice(0, index).filter(({ quantity }, indexAhead) => {
    const hasOpened = hasOpenedOnline(changes[indexAhead] ?? BATCH_CHANGE.ALL);
    return !hasOpened || (quantity === null && canChangeAll);
  });
};

/** Nothing that can never sell: over before it opens, or before what comes ahead of it. */
const assertFollowsBatchesAhead = (
  { name, opensAt, endsAt }: TicketBatch,
  batchesAhead: TicketBatch[],
): void => {
  const openingsAhead = batchesAhead.flatMap((batch) => batch.opensAt ?? []);
  if (opensAt && openingsAhead.some((opening) => opening >= opensAt)) {
    throw new DomainError(
      BATCH_ERROR.OUT_OF_ORDER,
      `"${name}" opens before the batch ahead of it. Batches open one after the other.`,
      { batch: name },
    );
  }
  const endsAhead = batchesAhead.flatMap((batch) => batch.endsAt ?? []);
  const mustBePastAtEnd = [...openingsAhead, ...endsAhead, ...(opensAt ? [opensAt] : [])];
  if (endsAt && mustBePastAtEnd.some((moment) => moment >= endsAt)) {
    throw overBeforeItOpensError(name);
  }
};

const assertSellsDuringSales = (batch: TicketBatch, typeName: string, sales: SalesTimes): void => {
  const { name, endsAt } = batch;
  if (endsAt !== null && endsAt <= sales.opensAt) {
    throw new DomainError(
      BATCH_ERROR.ENDS_BEFORE_SALES,
      `"${name}" of "${typeName}" ends before sales open, so nobody could buy it. Give it a later end first.`,
      { batch: name, ticketType: typeName },
    );
  }
  if (reachesSalesEnd(batch, sales.endsAt)) {
    throw new DomainError(
      BATCH_ERROR.AFTER_SALES,
      `"${name}" goes on after online sales have ended. Choose earlier times.`,
      { batch: name, ticketType: typeName },
    );
  }
};

const assertSellsTheRest = (
  { name, endsAt, quantity, priceMinor }: TicketBatch,
  type: { name: string; priceMinor: number },
): void => {
  if (endsAt !== null) {
    throw new DomainError(
      BATCH_ERROR.LAST_ENDS,
      `"${name}" is the last batch, so it sells what is left and has no end.`,
    );
  }
  if (quantity !== null) {
    throw new DomainError(
      BATCH_ERROR.LAST_HAS_NUMBER,
      `"${name}" is the last batch, so it sells what is left and has no number.`,
    );
  }
  if (priceMinor !== type.priceMinor) {
    throw new DomainError(
      BATCH_ERROR.LAST_PRICE,
      `The price of "${type.name}" is that of its last batch. Send the same for both.`,
    );
  }
};

/** Checks the batches of a draft at this moment: what was right when somebody typed it, or copied it to another date, may be over by now. */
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
export const assertBatchesFitNewSalesEnd = (
  unopenedBatches: (Pick<TicketBatch, 'name' | 'opensAt' | 'endsAt'> & { ticketType: string })[],
  { salesEndAt, isPass }: { salesEndAt: Date; isPass: boolean },
  now: Date,
): void => {
  const areSalesOver = salesEndAt <= now;
  if (areSalesOver) {
    return;
  }
  const lateBatch = unopenedBatches.find((batch) => reachesSalesEnd(batch, salesEndAt));
  if (!lateBatch) {
    return;
  }
  const { name, ticketType } = lateBatch;
  const tickets = `"${ticketType}"${isPass ? ' of the pass for all dates' : ''}`;
  throw new DomainError(
    BATCH_ERROR.CANNOT_FOLLOW,
    `Online sales would end before the batch "${name}" of ${tickets} has opened or ended. Change that batch first, or choose a later date.`,
    { batch: name, ticketType, isPass },
  );
};

/** The ticket type of an event on sale whose batches somebody wants to change. */
export const findTypeInBatches = <T extends { name: string; batches: TicketBatch[] }>(
  types: T[],
  name: string,
): T => {
  const type = types.find((candidate) => candidate.name === name);
  if (!type) {
    throw new DomainError(
      BATCH_ERROR.UNKNOWN_TICKET_TYPE,
      `This event has no ticket called "${name}".`,
    );
  }
  if (type.batches.length === 0) {
    throw new DomainError(
      BATCH_ERROR.ONE_PRICE,
      `"${name}" is on sale at one price, and that cannot change any more.`,
    );
  }
  return type;
};

/** The batches of an event on sale end after this moment. Only one that buyers can have now may end at once, and only when somebody says so. */
export const assertEndsAreAhead = (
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
    const isEndAhead = endsAt === null || endsAt > now;
    if (endsNow || change === BATCH_CHANGE.NOTHING || isEndAhead) {
      continue;
    }
    if (isOnSale) {
      throw new DomainError(
        BATCH_ERROR.END_HAS_PASSED,
        `The new end of "${name}" has passed already. Choose a later one, or end it now.`,
        { batch: name },
      );
    }
    throw overBeforeItOpensError(name);
  }
};

/** Something is left for the last batch, or nobody ever sees its price. `limits`: the sections that sell fewer places than they have. */
export const assertPlacesLeftForLastBatch = (
  type: { name: string; sectionIds: string[] },
  batches: TicketBatch[],
  sections: { id: string; capacity: number }[],
  limits: SectionLimit[],
): void => {
  const placesOf = new Map([
    ...sections.map(({ id, capacity }) => [id, capacity] as const),
    ...limits.map(({ sectionId, places }) => [sectionId, places] as const),
  ]);
  const places = sumBy(type.sectionIds, (id) => placesOf.get(id)!);
  const ticketsInBatches = sumBy(batches, ({ quantity }) => quantity ?? 0);
  if (ticketsInBatches > 0 && ticketsInBatches >= places) {
    throw new DomainError(
      BATCH_ERROR.TOO_MANY,
      `The batches of "${type.name}" have ${ticketsInBatches} tickets, and there are ${places} places. Leave some for the last batch.`,
      { places },
    );
  }
};

const reachesSalesEnd = (
  { opensAt, endsAt }: Pick<TicketBatch, 'opensAt' | 'endsAt'>,
  salesEndAt: Date,
): boolean => [opensAt, endsAt].some((moment) => moment !== null && moment >= salesEndAt);

const overBeforeItOpensError = (name: string): DomainError =>
  new DomainError(
    BATCH_ERROR.OVER_BEFORE_IT_OPENS,
    `"${name}" would be over before it opens. Choose a later end.`,
    { batch: name },
  );
