import { describe, expect, it } from 'vitest';
import { MAX_STROKES, countStrokes } from '@/modules/event/helpers/queue-strokes';

describe('the strokes of the line', () => {
  it('are one for each person when few are left', () => {
    expect([0, 1, 5, 8].map(countStrokes)).toEqual([0, 1, 5, 8]);
  });

  it('are two fewer each time a long line halves, so that it is seen to move from the first to the last', () => {
    expect(countStrokes(16)).toBeCloseTo(10);
    expect(countStrokes(8_000) - countStrokes(4_000)).toBeCloseTo(2);
  });

  it('are never more than can be drawn', () => {
    expect(countStrokes(10_000_000)).toBe(MAX_STROKES);
  });
});
