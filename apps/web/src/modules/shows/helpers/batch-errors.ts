import { BATCH_CHANGE, hasOpenedOnline, MAX_TICKET_NAME } from '@kataar/shared';
import { formatCount, plural } from '@/common/helpers/format';
import { getBatchEnd, isFieldEditable, isSameMinute } from '@/modules/shows/helpers/batch-form';
import { getOpeningMoment } from '@/modules/shows/helpers/opening-form';
import { PRICE_RULE, priceToMinor } from '@/modules/shows/helpers/price';
import { TIME_PASSED } from '@/modules/shows/helpers/series-form';
import { parseWholeNumber } from '@/modules/shows/helpers/whole-number';
import type { BatchContext, BatchOnSale, BatchRow, Errors } from '@/modules/shows/types/helpers';

/** By row and field, as in "2.price". These are the rules of the API, said beside the field that breaks them. */
export const validateBatches = (rows: BatchRow[], context: BatchContext): Errors => {
  const errors: Errors = {};
  const names = new Set<string>();
  let highestPrice = 0;
  let ticketCount = 0;
  for (const [index, row] of rows.entries()) {
    const isLast = index === rows.length - 1;
    const allowedChange = context.allowedChanges?.[index] ?? BATCH_CHANGE.ALL;
    const saved = context.savedOnSale?.get(row.key);
    const rowsBefore = findRowsToWaitFor(rows, index, context);
    const priceMinor = isLast ? context.lastPriceMinor : priceToMinor(row.price);
    ticketCount += parseWholeNumber(row.quantity, context.places) ?? 0;

    const rowErrors = {
      name: nameError(row, names),
      price: priceError(row, priceMinor, highestPrice, isLast),
      ...validateBatchOpening(row, rowsBefore, context),
      // The last one sells the rest: no number, no end
      ...(!isLast && {
        quantity: quantityError(row, saved, ticketCount, context.places),
        ...validateBatchEnd(row, saved, rowsBefore, context),
      }),
    };
    for (const [field, text] of Object.entries(rowErrors)) {
      // What nobody can type cannot be wrong either: Save would do nothing, and nobody would see why
      if (text && isFieldEditable(allowedChange, field)) {
        errors[`${row.key}.${field}`] = text;
      }
    }

    names.add(normalizeBatchName(row));
    highestPrice = Math.max(highestPrice, priceMinor ?? 0);
  }
  return errors;
};

/**
 * The batches that have to be over before this one can sell. As in the API: one on sale that has a number can sell out long before its end,
 * and none on sale stands in the way of one that has only its times left to change.
 */
const findRowsToWaitFor = (
  rows: BatchRow[],
  index: number,
  { allowedChanges = [] }: BatchContext,
): BatchRow[] => {
  const canChangeAll = (allowedChanges[index] ?? BATCH_CHANGE.ALL) === BATCH_CHANGE.ALL;
  return rows.slice(0, index).filter(({ quantity }, before) => {
    const isOnSale = hasOpenedOnline(allowedChanges[before] ?? BATCH_CHANGE.ALL);
    return !isOnSale || (!quantity.trim() && canChangeAll);
  });
};

const normalizeBatchName = ({ name }: BatchRow) => name.trim().toLowerCase();

const nameError = (row: BatchRow, namesBefore: Set<string>): string | null => {
  const name = row.name.trim();
  if (!name || name.length > MAX_TICKET_NAME) {
    return 'Name this batch.';
  }
  return namesBefore.has(normalizeBatchName(row)) ? 'Another batch has this name.' : null;
};

const priceError = (
  { price }: BatchRow,
  priceMinor: number | null,
  highestPriceBefore: number,
  isLast: boolean,
): string | null => {
  if (!isLast && !price.trim()) {
    return 'Type a price.';
  }
  if (!isLast && priceMinor === null) {
    return PRICE_RULE;
  }
  if (priceMinor === null || priceMinor >= highestPriceBefore) {
    return null;
  }
  return isLast
    ? 'The price of this ticket is lower than that of a batch before it. Prices never fall.'
    : 'Lower than the batch before it. Prices never fall.';
};

const validateBatchOpening = (
  row: BatchRow,
  rowsBefore: BatchRow[],
  context: BatchContext,
): Errors => {
  if (!row.opensLater) {
    return {};
  }
  const errors: Errors = {};
  if (!row.opensDate) {
    errors.opensDate = 'Choose the day it opens.';
  }
  if (!row.opensTime) {
    errors.opensTime = 'Choose the time it opens.';
  }
  const opening = getOpeningMoment(row, context.timezone);
  if (opening === null) {
    return errors;
  }
  if (opening <= context.now) {
    errors.opensTime = TIME_PASSED;
  } else if (opening <= getLastOpening(rowsBefore, context)) {
    errors.opensTime = 'The batch before it opens later than this.';
  } else if (isAfterSales(opening, context)) {
    errors.opensTime = 'Online sales are over by then.';
  }
  return errors;
};

const quantityError = (
  row: BatchRow,
  saved: BatchOnSale | undefined,
  ticketCount: number,
  places: number,
): string | null => {
  if (!row.quantity.trim()) {
    if (saved) {
      return 'Type how many.';
    }
    return row.ends
      ? null
      : 'Type how many, or set when it ends. Otherwise the next batch never opens.';
  }
  const quantity = parseWholeNumber(row.quantity, places);
  if (quantity === null) {
    return `Use a number from 1 to ${formatCount(places)}.`;
  }
  if (saved && quantity < saved.taken) {
    return `${formatCount(saved.taken)} are sold or being paid for, so it cannot have fewer.`;
  }
  if (ticketCount >= places) {
    return `That is ${plural(ticketCount, 'ticket')} in batches, and there are ${plural(places, 'place')}. Leave some for the last batch.`;
  }
  return null;
};

const validateBatchEnd = (
  row: BatchRow,
  saved: BatchOnSale | undefined,
  rowsBefore: BatchRow[],
  context: BatchContext,
): Errors => {
  const { timezone, salesOpen, now } = context;
  const end = getBatchEnd(row, timezone);
  const keepsEnd = saved !== undefined && isSameMinute(end, saved.endsAt);
  if (!row.ends || row.endsNow || keepsEnd) {
    return {};
  }
  const errors: Errors = {};
  if (!row.endsDate) {
    errors.endsDate = 'Choose the day it ends.';
  }
  if (!row.endsTime) {
    errors.endsTime = 'Choose the time it ends.';
  }
  if (end === null) {
    return errors;
  }
  const canSellFrom = Math.max(
    getLastOpening(rowsBefore, context),
    getOpeningMoment(row, timezone) ?? 0,
    ...rowsBefore.map((before) => getBatchEnd(before, timezone) ?? 0),
  );
  if (end <= now) {
    errors.endsTime = TIME_PASSED;
  } else if (end <= canSellFrom) {
    errors.endsTime = 'It would be over before it opens. Choose a later end.';
  } else if (salesOpen !== null && end <= salesOpen) {
    errors.endsTime = 'It ends before sales open.';
  } else if (isAfterSales(end, context)) {
    errors.endsTime = 'Online sales are over by then.';
  }
  return errors;
};

const getLastOpening = (rows: BatchRow[], { timezone }: BatchContext): number =>
  Math.max(0, ...rows.map((row) => getOpeningMoment(row, timezone) ?? 0));

/** Once online sales are over nothing has to fit before their end: a later date may open them again. */
const isAfterSales = (moment: number, { salesEnd, now }: BatchContext) =>
  salesEnd !== null && salesEnd > now && moment >= salesEnd;
