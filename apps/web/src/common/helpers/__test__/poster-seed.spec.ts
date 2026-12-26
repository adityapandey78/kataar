import { expect, test } from 'vitest';
import { contrast, inkOn, paletteFor, pickBySeed, randomFrom } from '@/common/helpers/poster-seed';

test('a name printed on any palette ground is readable at poster size', () => {
  const palettes = new Set(Array.from({ length: 200 }, (_, i) => paletteFor(`event-${i}`)));
  expect(palettes.size).toBe(7);
  const contrasts = [...palettes].map((ink) => contrast(inkOn(ink), ink.ground));
  expect(Math.min(...contrasts)).toBeGreaterThanOrEqual(3);
});

test('all dates of a series have one poster, and another event has another', () => {
  const sheet = (id: string) => [paletteFor(id), pickBySeed(id, 1_000), randomFrom(id)()];
  const first = '0193f2c4-7b1a-7c3d-9e2f-5a6b7c8d9e0f';
  expect(sheet('0193f9aa-0001-7d11-8b22-5a6b7c8d9e0f')).toEqual(sheet(first));
  expect(sheet('0193f2c4-7b1a-7c3d-9e2f-5a6b7c8d9e1f')).not.toEqual(sheet(first));
});
