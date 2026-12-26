import { describe, expect, it } from 'vitest';
import type { OnSaleGroup } from '../../contracts/discover.ts';
import { CITIES } from '../cities.ts';
import { countKinds, findCities, rankKinds } from '../suggestions.ts';

const group = (city: string | null, events: number): OnSaleGroup => ({
  city,
  category: 'music',
  type: null,
  events,
  outings: 0,
});

describe('the cities that somebody may mean', () => {
  it('are those we know by all their names, and those that only organizers know, the fullest first', () => {
    const groups = [
      group('Bombay', 2),
      group('mumbai', 3),
      group('Mumfordganj', 9),
      group('mumfordganj', 1),
      group(null, 50),
      group('Pune', 7),
    ];
    expect(findCities(['mum'], groups)).toEqual([
      { name: 'mumfordganj', events: 10 },
      { name: 'Mumbai', events: 5 },
    ]);
    expect(findCities([], groups)).toEqual([]);
  });

  it('are found at once, also among thousands that an organizer made up', () => {
    const groups = [
      ...Array.from({ length: 5_000 }, (_, at) => group(`Kville ${at}`, 1)),
      ...CITIES.map(({ name }) => group(name, 1)),
    ];
    const start = performance.now();
    expect(findCities(['k'], groups)).toHaveLength(3);
    // Every other request waits for this one. With all names compared to all others it took over a second
    expect(performance.now() - start).toBeLessThan(200);
  });
});

describe('the kinds that somebody may mean', () => {
  const groups: OnSaleGroup[] = [
    { city: 'Pune', category: 'outdoors', type: 'treks', events: 9, outings: 2 },
    { city: 'Pune', category: 'outdoors', type: 'camping', events: 5, outings: 0 },
    { city: 'Pune', category: 'sports', type: 'runs-and-rides', events: 4, outings: 1 },
  ];

  it('are counted as the list behind them counts, where outings have to say how hard they are, and runs have not', () => {
    const kinds = [
      { category: 'outdoors', type: null },
      { category: 'outdoors', type: 'treks' },
      { category: 'sports', type: 'runs-and-rides' },
    ] as const;
    expect(countKinds(groups, [...kinds]).map(({ events }) => events)).toEqual([3, 2, 4]);
  });

  it('are, before anything is typed, the fullest, and none with nothing in its list', () => {
    expect(rankKinds(groups).map(({ type }) => type)).toEqual(['runs-and-rides', 'treks']);
  });
});
