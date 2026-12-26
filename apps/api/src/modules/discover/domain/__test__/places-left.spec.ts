import { describe, expect, it } from 'vitest';
import { toPlacesLeft } from '@/modules/discover/domain/places-left.js';

describe('placesLeft', () => {
  it.each([
    [100, 0, 'many'],
    [100, 89, 'many'],
    [100, 90, 'few'],
    [100, 99, 'few'],
    [100, 100, 'none'],
    [1, 0, 'many'],
  ])('of %i places with %i taken says %s', (capacity, taken, expected) => {
    expect(toPlacesLeft(capacity, taken)).toBe(expected);
  });
});
