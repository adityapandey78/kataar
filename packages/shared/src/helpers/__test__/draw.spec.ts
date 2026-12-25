import { assert, asyncProperty, integer, string } from 'fast-check';
import { describe, expect, it } from 'vitest';
import { commitmentTo, positionOf } from '../draw.ts';

const numbers = (size: number) => Array.from({ length: size }, (_, index) => index + 1);
const drawn = (size: number, seed: string) =>
  Promise.all(numbers(size).map((number) => positionOf(number, { seed, size })));

describe('the draw', () => {
  it('gives each number one position, and leaves none empty', async () => {
    const everySize = asyncProperty(
      integer({ min: 1, max: 100 }),
      string({ minLength: 1 }),
      async (size, seed) => {
        expect((await drawn(size, seed)).toSorted((a, b) => a - b)).toEqual(numbers(size));
      },
    );
    await assert(everySize, {
      numRuns: 40,
      examples: [
        [1, 'one'],
        [16, 'one'],
        [17, 'one'],
      ],
    });
  });

  it('separates those who came together', async () => {
    const positions = await drawn(100, 'one');
    const together = positions.filter(
      (position, index) => index > 0 && Math.abs(position - positions[index - 1]!) === 1,
    );
    expect(together.length).toBeLessThan(10);
  });

  // A release in the middle of a sale must not move anybody, or make a published hash wrong
  it('is the one it has always been', async () => {
    expect(await drawn(5, 'one')).toEqual([5, 2, 1, 4, 3]);
    expect(await commitmentTo('one')).toBe(
      '7692c3ad3540bb803c020b3aee66cd8887123234ea0c6e7143c0add73ff431ed',
    );
  });

  it('is the same every time for one seed, and different for another', async () => {
    expect(await drawn(100, 'one')).toEqual(await drawn(100, 'one'));
    expect(await drawn(100, 'one')).not.toEqual(await drawn(100, 'two'));
  });

  // Each average has a standard error of about 0.08, so 0.4 is five of them
  it('gives those who came first no better positions than the others', async () => {
    const [size, draws] = [5, 300];
    const all = await Promise.all(
      Array.from({ length: draws }, (_, seed) => drawn(size, `seed ${seed}`)),
    );
    for (const number of numbers(size)) {
      const average = all.reduce((sum, positions) => sum + positions[number - 1]!, 0) / draws;
      expect(Math.abs(average - (size + 1) / 2)).toBeLessThan(0.4);
    }
  });

  it('keeps the order of those who came after it', async () => {
    expect(await positionOf(101, { seed: 'one', size: 100 })).toBe(101);
    expect(await positionOf(1, { seed: 'one', size: 0 })).toBe(1);
  });

  it('reaches the largest room it is made for', async () => {
    const size = 15_000_000;
    const position = await positionOf(1, { seed: 'one', size });
    expect(position).toBeGreaterThanOrEqual(1);
    expect(position).toBeLessThanOrEqual(size);
  });
});
