import { describe, expect, it } from 'vitest';
import { retryDelayMs } from '@/worker/domain/picture-retry.js';

describe('when a picture is looked at again', () => {
  it('is soon at first, then less and less often, and at least every hour', () => {
    expect([1, 2, 3].map(retryDelayMs)).toEqual([5_000, 10_000, 20_000]);
    expect(retryDelayMs(50)).toBe(3_600_000);
  });
});
