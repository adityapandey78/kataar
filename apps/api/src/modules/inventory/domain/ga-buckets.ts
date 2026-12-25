import { DomainError } from '@/common/errors/domain-error.js';

/**
 * General admission capacity is split across several counter rows ("buckets") so concurrent buyers
 * update different rows instead of queueing on one hot row.
 */
export const TARGET_BUCKET_SIZE = 250;
export const MAX_BUCKETS = 64;
/** For the tickets of a batch. Fewer, because a batch can be small and wanted by everybody at once, and a hold keeps its row for longer. Not fewer still, because an order has to fit into one. */
export const BATCH_BUCKET_SIZE = 100;

export function planBuckets(capacity: number, size = TARGET_BUCKET_SIZE): number[] {
  if (!Number.isInteger(capacity) || capacity < 1) {
    throw new DomainError('inventory.invalid_capacity', 'Capacity must be a whole number of 1 or more');
  }
  const count = Math.min(MAX_BUCKETS, Math.ceil(capacity / size));
  const base = Math.floor(capacity / count);
  const remainder = capacity % count;
  return Array.from({ length: count }, (_, i) => base + (i < remainder ? 1 : 0));
}

export interface BucketAvailability {
  bucketId: string;
  remaining: number;
}

export interface BucketAllocation {
  bucketId: string;
  quantity: number;
}

/** Fills `quantity` from the buckets in the order given, or returns null if they hold too few. */
export function allocateAcrossBuckets(available: BucketAvailability[], quantity: number): BucketAllocation[] | null {
  const allocation: BucketAllocation[] = [];
  let needed = quantity;
  for (const bucket of available) {
    if (needed === 0) break;
    const take = Math.min(bucket.remaining, needed);
    if (take > 0) {
      allocation.push({ bucketId: bucket.bucketId, quantity: take });
      needed -= take;
    }
  }
  return needed === 0 ? allocation : null;
}
