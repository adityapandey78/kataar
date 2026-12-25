import { describe, expect, it } from 'vitest';
import { keepWatch, lookAgainIn, mayHear, restedPlaces } from '@/worker/domain/places-back.js';
import type { Watch } from '@/worker/types/domain.js';

const start = Date.parse('2030-01-15T10:00:00.000Z');
const at = (seconds: number) => new Date(start + seconds * 1000);
/** What is known after looking at these moments, and finding so many free. */
const after = (...looks: [seconds: number, free: number][]) =>
  looks.reduce<Watch | null>((watch, [seconds, free]) => keepWatch(watch, free, at(seconds)), null);

describe('places that came back', () => {
  it('count once they have been free for half a minute', () => {
    expect(restedPlaces(after([0, 2]), at(0), false)).toBe(0);
    expect(restedPlaces(after([0, 2], [29, 2]), at(29), false)).toBe(0);
    expect(restedPlaces(after([0, 2], [30, 2]), at(30), false)).toBe(2);
  });

  it('are as many as were free all that time', () => {
    expect(restedPlaces(after([0, 4], [10, 1], [30, 6]), at(30), false)).toBe(1);
  });

  it('are none when somebody has held them in between', () => {
    expect(after([0, 1], [10, 0])).toBeNull();
    expect(restedPlaces(after([0, 1], [10, 0], [20, 1], [40, 1]), at(40), false)).toBe(0);
    expect(restedPlaces(null, at(40), false)).toBe(0);
  });

  it('belong to the queue first, for longer than a whole turn', () => {
    const watch = after([0, 3], [600, 3]);
    expect(restedPlaces(watch, at(600), true)).toBe(0);
    expect(restedPlaces(watch, at(720), true)).toBe(3);
  });
});

describe('how many hear of them', () => {
  it('is one for each place, and those who were told just now count', () => {
    expect(mayHear(3, 0)).toBe(3);
    expect(mayHear(3, 2)).toBe(1);
    expect(mayHear(1, 4)).toBe(0);
  });

  it('is never more than one transaction can write', () => {
    expect(mayHear(20_000, 0)).toBe(500);
  });
});

it('looks again after ten seconds, and later when a look itself takes long', () => {
  expect(lookAgainIn(3)).toBe(10_000);
  expect(lookAgainIn(900)).toBe(10_000);
  expect(lookAgainIn(9_000)).toBe(81_000);
});
