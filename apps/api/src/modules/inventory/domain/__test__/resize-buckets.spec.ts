import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { resizeBuckets } from '@/modules/inventory/domain/ga-buckets.js';

const sum = (numbers: number[]) => numbers.reduce((total, number) => total + number, 0);

describe('a batch that gets another number of tickets', () => {
  it('fills the buckets it has first, and adds buckets for the rest', () => {
    expect(resizeBuckets([10], 60)).toEqual([60]);
    expect(resizeBuckets([10], 250)).toEqual([84, 84, 82]);
    expect(resizeBuckets([40, 30], 75)).toEqual([75 - 30, 30]);
  });

  it('has exactly its new number, and no bucket ever loses a ticket that is taken', () => {
    const taken = fc.array(fc.integer({ min: 0, max: 100 }), { minLength: 1, maxLength: 8 });
    fc.assert(
      fc.property(taken, fc.integer({ min: 1, max: 2_000 }), (takenPerBucket, more) => {
        const quantity = sum(takenPerBucket) + more;
        const capacities = resizeBuckets(takenPerBucket, quantity);
        expect(sum(capacities)).toBe(quantity);
        expect(takenPerBucket.every((count, index) => capacities[index]! >= count)).toBe(true);
      }),
    );
  });
});
