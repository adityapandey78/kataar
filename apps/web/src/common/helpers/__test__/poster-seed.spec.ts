import { expect, test } from 'vitest';
import { contrast, onGround, paletteFor } from '@/common/helpers/poster-seed';

test('a name printed on any palette ground is readable at poster size', () => {
  const palettes = new Set(Array.from({ length: 200 }, (_, i) => paletteFor(`event-${i}`)));
  expect(palettes.size).toBe(7);
  const contrasts = [...palettes].map((ink) => contrast(onGround(ink), ink.ground));
  expect(Math.min(...contrasts)).toBeGreaterThanOrEqual(3);
});
