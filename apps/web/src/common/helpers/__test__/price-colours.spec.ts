import { expect, it } from 'vitest';
import { priceColours } from '@/common/helpers/price-colours';

it('gives sections of the same price the same colour, and different prices different ones', () => {
  const colours = priceColours([
    { id: 'cheap', priceMinor: 100 },
    { id: 'dear', priceMinor: 900 },
    { id: 'cheap too', priceMinor: 100 },
  ]);
  expect(colours.cheap).toBe(colours['cheap too']);
  expect(colours.cheap).not.toBe(colours.dear);
});

it('still has a colour for the ninth price', () => {
  const sections = Array.from({ length: 9 }, (_, i) => ({ id: String(i), priceMinor: i }));
  expect(Object.values(priceColours(sections)).every(Boolean)).toBe(true);
});
