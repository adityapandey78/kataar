import { describe, expect, it } from 'vitest';
import { STROKES, strokesFor } from '@/modules/event/helpers/line';

describe('the strokes of the line', () => {
  it('are one for each person when few are left', () => {
    expect([0, 1, 5, 8].map(strokesFor)).toEqual([0, 1, 5, 8]);
  });

  it('are two fewer each time a long line halves, so that it is seen to move from the first to the last', () => {
    expect(strokesFor(16)).toBeCloseTo(10);
    expect(strokesFor(8_000) - strokesFor(4_000)).toBeCloseTo(2);
  });

  it('are never more than can be drawn', () => {
    expect(strokesFor(10_000_000)).toBe(STROKES);
  });
});
