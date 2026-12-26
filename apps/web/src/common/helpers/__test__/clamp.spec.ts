import { expect, it } from 'vitest';
import { clamp } from '@/common/helpers/clamp';

it.each([
  ['stays between the two', 5, 0, 10, 5],
  ['is never below the low end', -3, 0, 10, 0],
  ['is never above the high end', 12, 0, 10, 10],
  ['takes the low end where there is no room between them', 5, 8, -20, 8],
])('%s', (_what, value, low, high, expected) => {
  expect(clamp(value, low, high)).toBe(expected);
});
