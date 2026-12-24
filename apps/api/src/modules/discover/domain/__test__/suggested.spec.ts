import { CITIES, type OnSaleGroup } from '@kataar/shared';
import { describe, expect, it } from 'vitest';
import { citiesLike } from '@/modules/discover/domain/suggested.js';

const group = (city: string | null, events: number): OnSaleGroup => ({ city, category: 'music', type: null, events });

describe('the cities that somebody may mean', () => {
  it('are those we know by all their names, and those that only organizers know, the fullest first', () => {
    const groups = [group('Bombay', 2), group('mumbai', 3), group('Mumfordganj', 9), group('mumfordganj', 1), group(null, 50), group('Pune', 7)];
    expect(citiesLike(['mum'], groups)).toEqual([{ name: 'mumfordganj', events: 10 }, { name: 'Mumbai', events: 5 }]);
    expect(citiesLike([], groups)).toEqual([]);
  });

  it('are found at once, also among thousands that an organizer made up', () => {
    const groups = [...Array.from({ length: 5_000 }, (_, at) => group(`Kville ${at}`, 1)), ...CITIES.map(({ name }) => group(name, 1))];
    const start = performance.now();
    expect(citiesLike(['k'], groups)).toHaveLength(3);
    // Every other request waits for this one. With all names compared to all others it took over a second
    expect(performance.now() - start).toBeLessThan(200);
  });
});
