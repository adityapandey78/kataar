import type { BatchTimes, Price } from '../types/helpers.ts';

const isPast = (at: Date | string | null, now: Date) => at !== null && new Date(at) <= now;

export const isBatchOver = (batch: BatchTimes, now: Date): boolean =>
  batch.soldOut || isPast(batch.endsAt, now);

/** The batch of a ticket type that is on sale, or opens next: the first that is not over. The last one never is, so there is none only without batches. */
export const currentBatch = <Batch extends BatchTimes>(
  batches: readonly Batch[],
  now: Date,
): Batch | undefined => batches.find((batch) => !isBatchOver(batch, now));

/**
 * A section, or whatever else has the price of its ticket type, at the price that counts now. `batches` are those of its type. The API, the page that stands open
 * and the organizer's figures all ask here, so whatever belongs to a price is taken over in one place.
 */
export const withCurrentPrice = <Priced extends Price>(
  priced: Priced,
  batches: readonly (BatchTimes & Pick<Priced, keyof Price & keyof Priced>)[],
  now: Date,
): Priced => {
  const batch = currentBatch(batches, now);
  if (!batch) {
    return priced;
  }
  const { priceMinor, bookingFeeMinor } = batch;
  return { ...priced, priceMinor, ...(bookingFeeMinor !== undefined && { bookingFeeMinor }) };
};

/** Of what `currentBatch` finds. */
export const isBatchOpen = ({ opensAt }: Pick<BatchTimes, 'opensAt'>, now: Date): boolean =>
  opensAt === null || isPast(opensAt, now);
