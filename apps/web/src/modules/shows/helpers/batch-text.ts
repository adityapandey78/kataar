import { BATCH_CHANGE, BATCH_CHANGES, type BatchChange } from '@kataar/shared';
import { CURRENCY } from '@/common/constants/currency';
import { formatDayTime, formatPrice, plural } from '@/common/helpers/format';
import { areBatchesEqual } from '@/modules/shows/helpers/batch-form';
import type { Batch, SavedBatch } from '@/modules/shows/types/helpers';

export const START_AGAIN =
  'Press Cancel to see the batches as they are now, then change them again.';

/** Not the shared `formatList`: here a comma stands before the "and". */
const formatBatchNames = (names: string[]) => new Intl.ListFormat('en').format(names);

/**
 * Why a form that was opened with `seen` cannot be saved any more: less can change by now, and something typed for it would be lost. Null: it can.
 * When `current` is another list, a colleague has changed it, and `changeBatches` says that.
 */
export const outdatedFormMessage = (seen: SavedBatch[], current: SavedBatch[]): string | null => {
  if (!areBatchesEqual(seen, current)) {
    return null;
  }
  const ended = findNamesLimitedTo(BATCH_CHANGE.NOTHING, seen, current);
  const onSale = findNamesLimitedTo(BATCH_CHANGE.QUANTITY_AND_END, seen, current);
  const timesOnly = findNamesLimitedTo(BATCH_CHANGE.TIMES, seen, current);
  if (ended.length + onSale.length + timesOnly.length === 0) {
    return null;
  }
  return [
    ended.length > 0 &&
      `${formatBatchNames(ended)} ${ended.length === 1 ? 'has' : 'have'} opened or ended meanwhile.`,
    onSale.length > 0 &&
      `${formatBatchNames(onSale)} ${onSale.length === 1 ? 'is' : 'are'} on sale by now, so only its number of tickets and its end can change.`,
    timesOnly.length > 0 && `Only the times of ${formatBatchNames(timesOnly)} can change by now.`,
    START_AGAIN,
  ]
    .filter(Boolean)
    .join(' ');
};

const findNamesLimitedTo = (
  allowedChange: BatchChange,
  seen: SavedBatch[],
  current: SavedBatch[],
): string[] =>
  current
    .filter(({ mayChange }, index) => {
      const allowedBefore = seen[index]!.mayChange;
      return (
        mayChange === allowedChange &&
        BATCH_CHANGES.indexOf(allowedChange) < BATCH_CHANGES.indexOf(allowedBefore)
      );
    })
    .map(({ name }) => name);

export const lockedBatchesNote = (names: string[]) =>
  names.length === 1
    ? `${formatBatchNames(names)} has opened or ended, and stays as buyers know it.`
    : `${formatBatchNames(names)} have opened or ended, and stay as buyers know them.`;

export const onSaleBatchesNote = (names: string[]) =>
  `${formatBatchNames(names)} ${names.length === 1 ? 'is' : 'are'} on sale. The number of tickets and the end can change. The name and the price stay, because buyers know them.`;

export const onlyTimesNote = (names: string[]) =>
  `Only the times of ${formatBatchNames(names)} can change. The rest stays, because somebody has tickets already or a later batch is over.`;

/** 'Early bird: ₹1,999, 500 tickets. Then Regular: ₹2,799.' */
export const batchesText = (batches: Batch[], timezone: string): string =>
  batches
    .map(({ name, priceMinor, opensAt, endsAt, quantity }, index) => {
      const facts = [
        formatPrice(priceMinor, CURRENCY),
        opensAt && `from ${formatDayTime(opensAt, timezone)}`,
        quantity !== null && plural(quantity, 'ticket'),
        endsAt && `until ${formatDayTime(endsAt, timezone)}`,
      ];
      return `${index > 0 ? 'Then ' : ''}${name}: ${facts.filter(Boolean).join(', ')}.`;
    })
    .join(' ');
