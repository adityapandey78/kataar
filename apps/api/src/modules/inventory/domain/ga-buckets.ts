import { INVENTORY_ERROR } from '@kataar/shared';
import { DomainError } from '@/common/errors/domain-error.js';

/**
 * General admission capacity is split across several counter rows ("buckets") so concurrent buyers
 * update different rows instead of queueing on one hot row.
 */
export const TARGET_BUCKET_SIZE = 250;
export const MAX_BUCKETS = 64;
/** For the tickets of a batch. Fewer, because a batch can be small and wanted by everybody at once, and a hold keeps its row for longer. Not fewer still, because an order has to fit into one. */
export const BATCH_BUCKET_SIZE = 100;

export const planBuckets = (capacity: number, size = TARGET_BUCKET_SIZE): number[] => {
  if (!Number.isInteger(capacity) || capacity < 1) {
    throw new DomainError(
      INVENTORY_ERROR.INVALID_CAPACITY,
      'Capacity must be a whole number of 1 or more',
    );
  }
  const count = Math.min(MAX_BUCKETS, Math.ceil(capacity / size));
  const base = Math.floor(capacity / count);
  const remainder = capacity % count;
  return Array.from({ length: count }, (_, i) => base + (i < remainder ? 1 : 0));
};

/**
 * The capacity of each bucket of a batch that gets another number of tickets. Every bucket keeps the tickets taken from it. What is free fills
 * one bucket after the other, because an order has to fit into one, and new buckets take the rest.
 */
export const resizeBuckets = (takenPerBucket: number[], quantity: number): number[] => {
  const planned = planBuckets(quantity, BATCH_BUCKET_SIZE);
  const bucketSize = Math.max(...planned);
  let free = quantity - takenPerBucket.reduce((total, taken) => total + taken, 0);

  return Array.from({ length: Math.max(takenPerBucket.length, planned.length) }, (_, index) => {
    const taken = takenPerBucket[index] ?? 0;
    const added = Math.min(free, Math.max(0, bucketSize - taken));
    free -= added;
    return taken + added;
  });
};

export interface BucketAvailability {
  bucketId: string;
  remaining: number;
}

export interface BucketAllocation {
  bucketId: string;
  quantity: number;
}

/** Fills `quantity` from the buckets in the order given, or returns null if they hold too few. */
export const allocateAcrossBuckets = (
  available: BucketAvailability[],
  quantity: number,
): BucketAllocation[] | null => {
  const allocation: BucketAllocation[] = [];
  let needed = quantity;
  for (const bucket of available) {
    if (needed === 0) {
      break;
    }
    const take = Math.min(bucket.remaining, needed);
    if (take > 0) {
      allocation.push({ bucketId: bucket.bucketId, quantity: take });
      needed -= take;
    }
  }
  return needed === 0 ? allocation : null;
};
