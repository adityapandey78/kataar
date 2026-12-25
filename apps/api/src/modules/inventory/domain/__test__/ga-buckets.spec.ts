import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  allocateAcrossBuckets,
  MAX_BUCKETS,
  planBuckets,
  TARGET_BUCKET_SIZE,
} from '@/modules/inventory/domain/ga-buckets.js';
import { errorCode } from '@test/unit/domain-error.js';

describe('planBuckets', () => {
  it('uses one bucket for a small section', () => {
    expect(planBuckets(40)).toEqual([40]);
  });

  it('splits capacity evenly, putting any remainder in the first buckets', () => {
    expect(planBuckets(TARGET_BUCKET_SIZE * 2 + 2)).toEqual([168, 167, 167]);
  });

  it('splits further when asked for smaller ones', () => {
    expect(planBuckets(250, 100)).toEqual([84, 83, 83]);
  });

  it('keeps every bucket at or below the target size until the bucket cap is reached', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: TARGET_BUCKET_SIZE * MAX_BUCKETS }), (capacity) => {
        expect(Math.max(...planBuckets(capacity))).toBeLessThanOrEqual(TARGET_BUCKET_SIZE);
      }),
    );
  });

  it(`never makes more than ${MAX_BUCKETS} buckets`, () => {
    expect(planBuckets(1_000_000)).toHaveLength(MAX_BUCKETS);
  });

  it('rejects a capacity below 1', () => {
    expect(errorCode(() => planBuckets(0))).toBe('inventory.invalid_capacity');
  });

  it('always sums to the capacity with bucket sizes at most one apart', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 500_000 }), (capacity) => {
        const buckets = planBuckets(capacity);
        expect(buckets.reduce((a, b) => a + b, 0)).toBe(capacity);
        expect(Math.max(...buckets) - Math.min(...buckets)).toBeLessThanOrEqual(1);
        expect(buckets.every((size) => size > 0)).toBe(true);
      }),
    );
  });
});

describe('allocateAcrossBuckets', () => {
  it('takes from buckets in the order given', () => {
    expect(
      allocateAcrossBuckets(
        [
          { bucketId: 'b1', remaining: 2 },
          { bucketId: 'b2', remaining: 5 },
        ],
        4,
      ),
    ).toEqual([
      { bucketId: 'b1', quantity: 2 },
      { bucketId: 'b2', quantity: 2 },
    ]);
  });

  it('skips empty buckets', () => {
    expect(
      allocateAcrossBuckets(
        [
          { bucketId: 'b1', remaining: 0 },
          { bucketId: 'b2', remaining: 3 },
        ],
        3,
      ),
    ).toEqual([{ bucketId: 'b2', quantity: 3 }]);
  });

  it('returns null when the buckets cannot cover the quantity', () => {
    expect(allocateAcrossBuckets([{ bucketId: 'b1', remaining: 2 }], 3)).toBeNull();
  });

  it('allocates exactly the quantity without overfilling any bucket, or returns null only when short', () => {
    const buckets = fc.uniqueArray(
      fc.record({ bucketId: fc.uuid(), remaining: fc.integer({ min: 0, max: 50 }) }),
      { selector: (b) => b.bucketId, maxLength: 10 },
    );
    fc.assert(
      fc.property(buckets, fc.integer({ min: 1, max: 100 }), (available, quantity) => {
        const totalRemaining = available.reduce((sum, bucket) => sum + bucket.remaining, 0);
        const remainingIn = new Map(available.map((bucket) => [bucket.bucketId, bucket.remaining]));
        const allocation = allocateAcrossBuckets(available, quantity);
        const parts = allocation ?? [];

        expect(allocation === null).toBe(totalRemaining < quantity);
        expect(parts.reduce((sum, part) => sum + part.quantity, 0)).toBe(allocation ? quantity : 0);
        expect(
          parts.every(
            (part) => part.quantity > 0 && part.quantity <= (remainingIn.get(part.bucketId) ?? 0),
          ),
        ).toBe(true);
      }),
    );
  });
});
