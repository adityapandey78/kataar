import { batchNow, isBatchOpen, isBatchOver, type Json, type SaleBatch } from '@kataar/shared';
import { BATCH_PHASE, type BatchPhase } from '@/common/constants/progress';
import { formatDayTime, formatPrice, plural } from '@/common/helpers/format';

/** Also an organizer's, at their own price. */
type Batch = Omit<Json<SaleBatch>, 'bookingFeeMinor'>;

export interface BatchLine {
  id: string;
  name: string;
  price: string;
  /** What to know of it now. */
  state: string;
  is: BatchPhase;
}

interface Around {
  currency: string;
  timezone: string;
  salesOpenAt: string | null;
}

/** The batches of one ticket type, in the order they sell: what each costs, and when. */
export const batchLines = (
  batches: Batch[],
  { currency, timezone, salesOpenAt }: Around,
  now: number,
): BatchLine[] => {
  const at = new Date(now);
  const beforeSales = salesOpenAt !== null && Date.parse(salesOpenAt) > now;
  const current = batchNow(batches, at);
  const starts = ({ opensAt }: Batch, sells: boolean, before: Batch | undefined): string => {
    if (sells) {
      return beforeSales ? 'When sales open' : 'On sale now';
    }
    if (opensAt && Date.parse(opensAt) > now) {
      return `From ${formatDayTime(opensAt, timezone)}`;
    }
    // Only one that waits for another has not opened, and the first waits for none
    return `After ${before!.name}`;
  };

  return batches.map((batch, index) => {
    const line = { id: batch.id, name: batch.name, price: formatPrice(batch.priceMinor, currency) };
    if (isBatchOver(batch, at)) {
      return { ...line, state: batch.soldOut ? 'Sold out' : 'Over', is: BATCH_PHASE.OVER };
    }
    const sells = batch === current && isBatchOpen(batch, at);
    const about = [
      starts(batch, sells, batches[index - 1]),
      batch.quantity !== null && plural(batch.quantity, 'ticket'),
      batch.endsAt && `until ${formatDayTime(batch.endsAt, timezone)}`,
    ];
    return {
      ...line,
      state: about.filter(Boolean).join(', '),
      is: sells && !beforeSales ? BATCH_PHASE.OPEN : BATCH_PHASE.AHEAD,
    };
  });
};
