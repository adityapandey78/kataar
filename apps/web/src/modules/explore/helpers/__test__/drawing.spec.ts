import { describe, expect, it } from 'vitest';
import { EVENT_CATEGORIES } from '@kataar/shared';
import { drawingOf, FIELD, STROKES } from '@/modules/explore/helpers/drawing';

describe('the drawing of a category', () => {
  const drawn = EVENT_CATEGORIES.filter((category) => category !== 'other');

  it('is another one for each of them', () => {
    expect(new Set(drawn.map((category) => drawingOf(category, STROKES.phone))).size).toBe(drawn.length);
  });

  it.each(drawn)('stays on its field: %s', (category) => {
    for (const strokes of Object.values(STROKES)) {
      for (const [, top, height] of drawingOf(category, strokes).matchAll(/M\d+ (-?[\d.]+)h3v(-?[\d.]+)h-3z/g)) {
        expect(Number(top)).toBeGreaterThanOrEqual(0);
        expect(Number(height)).toBeGreaterThan(0);
        expect(Number(top) + Number(height)).toBeLessThanOrEqual(FIELD + 0.1);
      }
    }
  });
});
