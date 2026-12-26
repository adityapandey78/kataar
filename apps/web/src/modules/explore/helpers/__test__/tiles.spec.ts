import { describe, expect, it } from 'vitest';
import { NO_FILTERS } from '@/modules/explore/helpers/filters';
import { buildTiles } from '@/modules/explore/helpers/tiles';
import type { Counts } from '@/modules/explore/types/explore';

const counts = {
  cities: ['Pune', 'Goa', 'Agra', 'Leh', 'Puri'].map((name, i) => ({
    name,
    events: [9, 12, 3, 4, 2][i],
  })),
  types: ['plays', 'treks', 'garba', 'jazz-and-blues'].map((type, i) => ({ type, events: 6 - i })),
} as unknown as Counts;

describe('the tiles of Explore', () => {
  it('are the cities with the most events, for all of India', () => {
    const tiles = buildTiles(NO_FILTERS, counts);
    expect(tiles.map(({ name, events }) => [name, events])).toEqual([
      ['Goa', 12],
      ['Pune', 9],
      ['Leh', 4],
      ['Agra', 3],
    ]);
    expect(tiles[0]?.filters).toEqual({ ...NO_FILTERS, city: 'Goa' });
  });

  it('are the kinds with the most events, in a city, and stay in it', () => {
    const inPune = { ...NO_FILTERS, city: 'Pune' };
    const tiles = buildTiles(inPune, counts);
    expect(tiles.map(({ name }) => name)).toEqual([
      'Plays',
      'Treks and hikes',
      'Garba and dandiya',
      'Jazz and blues',
    ]);
    expect(tiles[1]?.filters).toEqual({ ...inPune, type: 'treks' });
  });

  it('never print a city that only an organizer has heard of', () => {
    const cities = [...counts.cities, { name: 'Refund desk, call 98', events: 99 }];
    expect(buildTiles(NO_FILTERS, { ...counts, cities }).map(({ name }) => name)).toEqual([
      'Goa',
      'Pune',
      'Leh',
      'Agra',
    ]);
  });

  it('are eight at most', () => {
    const kinds = ['plays', 'treks', 'garba', 'jazz-and-blues', 'stand-up'] as const;
    const more = ['poetry-and-storytelling', 'camping', 'runs-and-rides', 'matches'] as const;
    const types = [...kinds, ...more].map((type, i) => ({ type, events: 20 - i }));
    const tiles = buildTiles({ ...NO_FILTERS, city: 'Pune' }, { ...counts, types });
    expect(tiles.map(({ events }) => events)).toEqual([20, 19, 18, 17, 16, 15, 14, 13]);
  });

  it('are not there when they would be fewer than four', () => {
    expect(
      buildTiles({ ...NO_FILTERS, city: 'Pune' }, { ...counts, types: counts.types.slice(1) }),
    ).toEqual([]);
  });
});
