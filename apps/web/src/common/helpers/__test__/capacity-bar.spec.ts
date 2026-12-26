import { describe, expect, it } from 'vitest';
import { capacityBarStrokes } from '@/common/helpers/capacity-bar';

describe('the house line', () => {
  it('gives every place a stroke while they fit', () => {
    expect(capacityBarStrokes({ capacity: 60, sold: 55, held: 2 }, 120)).toEqual({
      sold: 55,
      held: 2,
      free: 3,
    });
  });

  it('draws a larger house in proportion', () => {
    expect(capacityBarStrokes({ capacity: 1_000, sold: 500, held: 100 }, 100)).toEqual({
      sold: 50,
      held: 10,
      free: 40,
    });
  });

  it('never hides one sale, one hold or the last free place', () => {
    expect(capacityBarStrokes({ capacity: 50_544, sold: 1, held: 1 }, 100)).toEqual({
      sold: 1,
      held: 1,
      free: 98,
    });
    expect(capacityBarStrokes({ capacity: 50_544, sold: 50_543, held: 0 }, 100)).toEqual({
      sold: 99,
      held: 0,
      free: 1,
    });
    expect(capacityBarStrokes({ capacity: 50_544, sold: 50_544, held: 0 }, 100)).toEqual({
      sold: 100,
      held: 0,
      free: 0,
    });
  });
});
