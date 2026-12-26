import { describe, expect, it } from 'vitest';
import { EVENT_CATEGORIES } from '@kataar/shared';
import { FIELD_HEIGHT, STROKE_COUNT, buildStrokes } from '@/modules/explore/helpers/drawing';

describe('the drawing of a category', () => {
  const drawn = EVENT_CATEGORIES.filter((category) => category !== 'other');
  const both = drawn.flatMap((category) =>
    Object.values(STROKE_COUNT).map((count) => [category, count] as const),
  );

  it('is another one for each of them', () => {
    expect(
      new Set(drawn.map((category) => JSON.stringify(buildStrokes(category, STROKE_COUNT.phone))))
        .size,
    ).toBe(drawn.length);
  });

  it.each(both)('stays on its field: %s with %i strokes', (category, count) => {
    for (const { top, height } of buildStrokes(category, count)) {
      expect(top).toBeGreaterThanOrEqual(0);
      expect(height).toBeGreaterThan(0);
      expect(top + height).toBeLessThanOrEqual(FIELD_HEIGHT);
    }
  });

  it.each(both)('is whole within a second: %s with %i strokes', (category, count) => {
    const delays = buildStrokes(category, count).map(({ delayMs }) => delayMs);
    expect(Math.min(...delays)).toBeLessThan(10);
    expect(Math.max(...delays)).toBe(420);
  });

  it('smiles from left to right', () => {
    const delays = buildStrokes('comedy', STROKE_COUNT.wide).map(({ delayMs }) => delayMs);
    expect(delays).toEqual(delays.toSorted((a, b) => a - b));
  });

  it('starts as a closed curtain, which opens from the middle', () => {
    const curtain = buildStrokes('theatre', STROKE_COUNT.wide);
    for (const { height, initialScale } of curtain) {
      expect(height * initialScale!).toBeCloseTo(FIELD_HEIGHT, 0);
    }
    expect(curtain[64]!.delayMs).toBeLessThan(curtain[0]!.delayMs);
    expect(curtain[64]!.delayMs).toBeLessThan(curtain.at(-1)!.delayMs);
  });

  it('ends no frame on a wall without its other side', () => {
    for (const count of Object.values(STROKE_COUNT)) {
      const sides = buildStrokes('exhibition', count).filter(({ height }) => height > 30);
      expect(sides.length % 2).toBe(0);
    }
  });
});
