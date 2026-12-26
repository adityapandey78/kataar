import { BATCH_OVER_REASON, HOLD_ERROR } from '@kataar/shared';
import { ConflictError } from '@/common/errors/domain-error.js';
import type { Tx } from '@/common/types/db.js';
import { assertBatchOpenToBuyers, hasEnded } from '@/modules/inventory/domain/batches.js';
import {
  countMostInOneBucket,
  takeFromBucket,
} from '@/modules/inventory/repositories/batch-buckets.js';
import { pricesChangedError } from '@/modules/inventory/repositories/batches.js';
import type { Batch, SkippedBatch } from '@/modules/inventory/types/domain.js';
import type { WantedTickets } from '@/modules/inventory/types/services.js';

/**
 * Takes the tickets from the batch whose price counts: the first that is not over and has all of them in one bucket.
 * Throws `hold.batch_has_lapsed` when holds that ran out may be why it has not.
 */
export const takeFromBatches = async (
  tx: Tx,
  batches: Batch[],
  { quantity, now, isBuyer, isLastTry }: WantedTickets,
): Promise<{ batch: Batch; bucketId: string | null; skippedBatches: SkippedBatch[] }> => {
  const skippedBatches: SkippedBatch[] = [];
  for (const batch of batches) {
    const { id, name } = batch;
    if (hasEnded(batch, now)) {
      skippedBatches.push({ id, name, because: BATCH_OVER_REASON.ENDED, left: 0 });
      continue;
    }
    // One that the door has emptied before it opened is over, and holds nobody up
    if (isBuyer && !batch.soldOut) {
      assertBatchOpenToBuyers(batch, skippedBatches, now);
    }
    if (batch.quantity === null) {
      return { batch, bucketId: null, skippedBatches };
    }
    const bucketId = batch.soldOut ? null : await takeFromBucket(tx, id, quantity, now);
    if (bucketId) {
      return { batch, bucketId, skippedBatches };
    }
    if (batch.hasLapsed && !isLastTry) {
      throw new ConflictError(
        HOLD_ERROR.BATCH_HAS_LAPSED,
        'Some of these tickets come back at this moment. Nothing is held yet. Try again.',
      );
    }
    const left = batch.soldOut ? 0 : await countMostInOneBucket(tx, id);
    // Given back, or the number changed, since we looked
    if (left >= quantity) {
      throw pricesChangedError();
    }
    skippedBatches.push({
      id,
      name,
      because: left === 0 ? BATCH_OVER_REASON.SOLD_OUT : BATCH_OVER_REASON.TOO_FEW,
      left,
    });
  }
  throw new Error('The last batch of a ticket type has an end or a number');
};
