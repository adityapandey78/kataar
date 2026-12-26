import { BATCH_CHANGE, type BatchChange, MAX_BATCHES, MINUTE_MS } from '@kataar/shared';
import { momentAt, wallClock } from '@/common/helpers/wall-clock';
import { toIso } from '@/modules/shows/helpers/form-times';
import { getOpeningMoment } from '@/modules/shows/helpers/opening-form';
import { minorToPrice, priceToMinor } from '@/modules/shows/helpers/price';
import { parseWholeNumber } from '@/modules/shows/helpers/whole-number';
import type { Batch, BatchRow, ChangedBatch, SavedBatch } from '@/modules/shows/types/helpers';

const createBatchRow = (key: number, name = ''): BatchRow => ({
  key,
  name,
  price: '',
  quantity: '',
  opensLater: false,
  opensDate: null,
  opensTime: null,
  ends: false,
  endsDate: null,
  endsTime: null,
});

export const createFirstBatchRows = (): BatchRow[] => [
  createBatchRow(0, 'Early bird'),
  createBatchRow(1, 'Regular'),
];

export const canAddBatchRow = (rows: BatchRow[]) => rows.length < MAX_BATCHES;

/** Before the last one, which sells the rest. */
export const addBatchRow = (rows: BatchRow[]): BatchRow[] =>
  rows.toSpliced(-1, 0, createBatchRow(Math.max(...rows.map(({ key }) => key)) + 1));

/** `edit` answers null for a ticket that sells at one price again. */
export const editBatches = (
  batchesBySection: Record<string, BatchRow[]>,
  sectionId: string,
  edit: (rows: BatchRow[] | undefined) => BatchRow[] | null,
): Record<string, BatchRow[]> => {
  const { [sectionId]: rows, ...others } = batchesBySection;
  const editedRows = edit(rows);
  return editedRows ? { ...others, [sectionId]: editedRows } : others;
};

export const getBatchEnd = (
  { ends, endsDate, endsTime }: BatchRow,
  timezone: string,
): number | null => (ends && endsDate && endsTime ? momentAt(endsDate, endsTime, timezone) : null);

const toMilliseconds = (time: string | null) => (time === null ? null : Date.parse(time));

/** Only for rows without errors. */
export const toBatchesBody = (
  rows: BatchRow[],
  lastPriceMinor: number,
  timezone: string,
): ChangedBatch[] =>
  rows.map((row, index) => {
    const batch = { name: row.name.trim(), opensAt: toIso(getOpeningMoment(row, timezone)) };
    const isLast = index === rows.length - 1;
    if (isLast) {
      return { ...batch, priceMinor: lastPriceMinor, endsAt: null, quantity: null };
    }
    return {
      ...batch,
      priceMinor: priceToMinor(row.price)!,
      endsAt: toIso(getBatchEnd(row, timezone)),
      quantity: parseWholeNumber(row.quantity, Number.MAX_SAFE_INTEGER),
      ...(row.endsNow && { endsNow: true }),
    };
  });

export const toBatchRows = (batches: Batch[], timezone: string): BatchRow[] =>
  batches.map(({ name, priceMinor, opensAt, endsAt, quantity }, key) => {
    const opening = opensAt ? wallClock(opensAt, timezone) : null;
    const end = endsAt ? wallClock(endsAt, timezone) : null;
    return {
      key,
      name,
      price: minorToPrice(priceMinor),
      quantity: quantity === null ? '' : String(quantity),
      opensLater: opensAt !== null,
      opensDate: opening?.date ?? null,
      opensTime: opening?.time ?? null,
      ends: endsAt !== null,
      endsDate: end?.date ?? null,
      endsTime: end?.time ?? null,
    };
  });

const pickBatchSettings = ({ name, priceMinor, opensAt, endsAt, quantity }: Batch): Batch => ({
  name,
  priceMinor,
  opensAt,
  endsAt,
  quantity,
});

export const areBatchesEqual = (batches: Batch[], others: Batch[]): boolean => {
  // One moment can be written in two ways, so moments are compared as numbers
  const serialize = (list: Batch[]) =>
    JSON.stringify(
      list.map(pickBatchSettings).map((batch) => ({
        ...batch,
        opensAt: toMilliseconds(batch.opensAt),
        endsAt: toMilliseconds(batch.endsAt),
      })),
    );
  return serialize(batches) === serialize(others);
};

/** Whether both are the same as far as a form can say: it knows no seconds. */
export const isSameMinute = (moment: number | null, other: number | null) => {
  if (moment === null || other === null) {
    return moment === other;
  }
  return Math.floor(moment / MINUTE_MS) === Math.floor(other / MINUTE_MS);
};

/** What could not be typed goes back exactly as it came. Without `saved` it is a new batch. */
export const keepLockedFields = (
  typed: ChangedBatch,
  saved: SavedBatch | undefined,
): ChangedBatch => {
  switch (saved?.mayChange) {
    case undefined:
    case BATCH_CHANGE.ALL:
      return typed;
    case BATCH_CHANGE.TIMES:
      return { ...pickBatchSettings(saved), opensAt: typed.opensAt, endsAt: typed.endsAt };
    case BATCH_CHANGE.QUANTITY_AND_END: {
      const keepsEnd = isSameMinute(toMilliseconds(typed.endsAt), toMilliseconds(saved.endsAt));
      return {
        ...pickBatchSettings(saved),
        quantity: typed.quantity,
        endsAt: keepsEnd ? saved.endsAt : typed.endsAt,
        ...(typed.endsNow && { endsNow: true }),
      };
    }
    case BATCH_CHANGE.NOTHING:
      return pickBatchSettings(saved);
  }
};

/** `field` as in the errors of a row: 'price', 'opensDate', 'endsTime'. */
export const isFieldEditable = (allowedChange: BatchChange, field: string): boolean => {
  switch (allowedChange) {
    case BATCH_CHANGE.NOTHING:
      return false;
    case BATCH_CHANGE.QUANTITY_AND_END:
      return field === 'quantity' || field.startsWith('ends');
    case BATCH_CHANGE.TIMES:
      return field.startsWith('opens') || field.startsWith('ends');
    case BATCH_CHANGE.ALL:
      return true;
  }
};
