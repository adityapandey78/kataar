import { describe, expect, it } from 'vitest';
import { fillsSheet, isSmall } from '@/common/helpers/poster-fit';

describe('a picture on the sheet of a poster', () => {
  it.each([
    ['4 to 5', 800, 1_000, true],
    ['a little wider', 830, 1_000, true],
    ['an A4 page', 1_240, 1_754, false],
    ['a square', 1_000, 1_000, false],
    ['a photo lying down', 1_600, 900, false],
    ['4 to 5, and small', 400, 500, false],
  ])(
    'fills it only when it has its shape and is large enough: %s',
    (_what, width, height, fills) => {
      expect(fillsSheet({ width, height })).toBe(fills);
    },
  );

  it('is small by its short side', () => {
    expect([isSmall({ width: 599, height: 2_000 }), isSmall({ width: 600, height: 600 })]).toEqual([
      true,
      false,
    ]);
  });
});
