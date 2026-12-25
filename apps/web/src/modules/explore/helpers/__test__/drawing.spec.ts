import { describe, expect, it } from 'vitest';
import { EVENT_CATEGORIES } from '@kataar/shared';
import { FIELD, STROKES, strokesOf } from '@/modules/explore/helpers/drawing';

describe('the drawing of a category', () => {
  const drawn = EVENT_CATEGORIES.filter((category) => category !== 'other');
  const both = drawn.flatMap((category) =>
    Object.values(STROKES).map((count) => [category, count] as const),
  );

  it('is another one for each of them', () => {
    expect(
      new Set(drawn.map((category) => JSON.stringify(strokesOf(category, STROKES.phone)))).size,
    ).toBe(drawn.length);
  });

  it.each(both)('stays on its field: %s with %i strokes', (category, count) => {
    for (const { top, height } of strokesOf(category, count)) {
      expect(top).toBeGreaterThanOrEqual(0);
      expect(height).toBeGreaterThan(0);
      expect(top + height).toBeLessThanOrEqual(FIELD);
    }
  });

  it.each(both)('is whole within a second: %s with %i strokes', (category, count) => {
    const delays = strokesOf(category, count).map(({ delay }) => delay);
    expect(Math.min(...delays)).toBeLessThan(10);
    expect(Math.max(...delays)).toBe(420);
  });

  it('smiles from left to right', () => {
    const delays = strokesOf('comedy', STROKES.wide).map(({ delay }) => delay);
    expect(delays).toEqual(delays.toSorted((a, b) => a - b));
  });

  it('starts as a closed curtain, which opens from the middle', () => {
    const curtain = strokesOf('theatre', STROKES.wide);
    for (const { height, from } of curtain) {
      expect(height * from!).toBeCloseTo(FIELD, 0);
    }
    expect(curtain[64]!.delay).toBeLessThan(curtain[0]!.delay);
    expect(curtain[64]!.delay).toBeLessThan(curtain.at(-1)!.delay);
  });

  it('ends no frame on a wall without its other side', () => {
    for (const count of Object.values(STROKES)) {
      const sides = strokesOf('exhibition', count).filter(({ height }) => height > 30);
      expect(sides.length % 2).toBe(0);
    }
  });
});
