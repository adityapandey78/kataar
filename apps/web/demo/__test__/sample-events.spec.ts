import { describe, expect, it } from 'vitest';
import { cityNamed, MOST_OF_ORGANIZER, EVENTS_FOR_CHOICE, EVENTS_FOR_SHELF } from '@kataar/shared';
import { ORGANIZERS } from '../india-events.ts';
import { indiaStores } from '../india.ts';
import { SHOWS } from '../shows.ts';

const shows = () =>
  indiaStores().flatMap(({ slug, shows }) => shows.map((show) => ({ ...show, store: slug })));

describe('the events of the demo', () => {
  it('can be made', () => {
    expect(SHOWS.length).toBeGreaterThan(0);
    expect(shows().length).toBeGreaterThan(500);
  });

  it('are enough in the largest cities for every section of Explore', () => {
    const perCity = Map.groupBy(shows(), ({ city }) => cityNamed(city)?.name ?? city);
    const largest = [...perCity.values()].filter(({ length }) => length >= EVENTS_FOR_CHOICE);
    expect(largest.length).toBeGreaterThanOrEqual(4);
  });

  it('are by enough organizers of each kind that a section of one kind fills', () => {
    const perCategory = Map.groupBy(ORGANIZERS, ({ category }) => category);
    const tooFew = [...perCategory].filter(
      ([, organizers]) => organizers.length * MOST_OF_ORGANIZER < EVENTS_FOR_SHELF,
    );
    expect(tooFew).toEqual([]);
    expect(new Set(ORGANIZERS.map(({ slug }) => slug)).size).toBe(ORGANIZERS.length);
  });
});
