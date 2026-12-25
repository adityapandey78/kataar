import { describe, expect, it } from 'vitest';
import { addUp } from '@/modules/sales/domain/add-up.js';

describe('addUp', () => {
  it('adds up the figures it is asked for, and leaves the rest out', () => {
    const parts = [
      { day: 'Monday', tickets: 2, salesMinor: 500 },
      { day: 'Tuesday', tickets: 1, salesMinor: 250 },
    ];
    expect(addUp({ tickets: 0, salesMinor: 0 }, parts)).toEqual({ tickets: 3, salesMinor: 750 });
  });

  it('is zero without parts', () => {
    expect(addUp({ tickets: 0 }, [])).toEqual({ tickets: 0 });
  });
});
