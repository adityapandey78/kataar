import { currentBatch, isBatchOpen, isBatchOver } from '@kataar/shared';
import { BATCH_PHASE } from '@/common/constants/progress';
import { formatDayTime, formatPrice, plural } from '@/common/helpers/format';
import type { BatchSurroundings, Batch, BatchLine } from '@/common/types/helpers';

export const batchLines = (
  batches: Batch[],
  { currency, timezone, salesOpenAt }: BatchSurroundings,
  now: number,
): BatchLine[] => {
  const moment = new Date(now);
  const isBeforeSales = salesOpenAt !== null && Date.parse(salesOpenAt) > now;
  const current = currentBatch(batches, moment);

  const startText = (batch: Batch, isSelling: boolean, previous: Batch | undefined): string => {
    if (isSelling) {
      return isBeforeSales ? 'When sales open' : 'On sale now';
    }
    if (batch.opensAt && Date.parse(batch.opensAt) > now) {
      return `From ${formatDayTime(batch.opensAt, timezone)}`;
    }
    // Only one that waits for another has not opened, and the first waits for none
    return `After ${previous!.name}`;
  };

  return batches.map((batch, index) => {
    const line = { id: batch.id, name: batch.name, price: formatPrice(batch.priceMinor, currency) };
    if (isBatchOver(batch, moment)) {
      return { ...line, state: batch.soldOut ? 'Sold out' : 'Over', phase: BATCH_PHASE.OVER };
    }
    const isSelling = batch === current && isBatchOpen(batch, moment);
    const state = [
      startText(batch, isSelling, batches[index - 1]),
      batch.quantity !== null && plural(batch.quantity, 'ticket'),
      batch.endsAt && `until ${formatDayTime(batch.endsAt, timezone)}`,
    ];
    return {
      ...line,
      state: state.filter(Boolean).join(', '),
      phase: isSelling && !isBeforeSales ? BATCH_PHASE.OPEN : BATCH_PHASE.AHEAD,
    };
  });
};
