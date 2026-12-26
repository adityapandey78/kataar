import { describe, expect, it } from 'vitest';
import { explainShelfPlace } from '@/modules/discover/domain/shelf-place.js';

const event = (id: string, slug = `store-${id}`, day = 2) => ({
  id,
  seriesId: null,
  series: null as { id: string } | null,
  name: `Event ${id}`,
  startsAt: new Date(Date.UTC(2027, 0, day)),
  store: { slug },
});
const mine = event('mine', 'us');
const four = ['a', 'b', 'c', 'd'].map((id) => event(id));
/** Of the weekend and new, complete, in a large city, and on no shelf. */
const seen = {
  event: mine,
  isOfWeekend: true,
  isNew: true,
  hasPlaces: true,
  missing: [],
  eventsInCity: 60,
  shelves: { weekend: four, picked: [], fresh: four },
};

describe('where an event stands on Explore', () => {
  it('is the shelf that people see it on', () => {
    expect(
      explainShelfPlace({ ...seen, shelves: { weekend: [...four, mine], picked: [], fresh: [] } }),
    ).toEqual({ shelf: 'weekend', miss: null });
    expect(
      explainShelfPlace({ ...seen, shelves: { weekend: four, picked: [], fresh: [mine] } }),
    ).toEqual({ shelf: 'fresh', miss: null });
  });

  it('is first of all the shelf that somebody chose it for, and that one is never held out to anybody else', () => {
    expect(
      explainShelfPlace({
        ...seen,
        shelves: { weekend: [...four, mine], picked: [mine], fresh: [] },
      }),
    ).toEqual({ shelf: 'picked', miss: null });
    expect(
      explainShelfPlace({
        ...seen,
        isOfWeekend: false,
        isNew: false,
        shelves: { weekend: [], picked: four, fresh: [] },
      }),
    ).toBeNull();
  });

  it('is also where another date of its series stands', () => {
    const saturday = { ...event('first', 'us'), series: { id: 'trek' } };
    expect(
      explainShelfPlace({
        ...seen,
        event: { ...mine, seriesId: 'trek' },
        shelves: { weekend: [saturday, ...four], picked: [], fresh: [] },
      }),
    ).toEqual({ shelf: 'weekend', miss: null });
    expect(
      explainShelfPlace({
        ...seen,
        shelves: { weekend: [saturday, ...four], picked: [], fresh: [] },
      })?.miss,
    ).not.toBeNull();
  });

  it('is told about the next shelf only, and about none that it does not fit', () => {
    expect(explainShelfPlace(seen)?.shelf).toBe('weekend');
    expect(explainShelfPlace({ ...seen, isOfWeekend: false })?.shelf).toBe('fresh');
    expect(explainShelfPlace({ ...seen, isOfWeekend: false, isNew: false })).toBeNull();
  });

  it.each([
    [
      'its city has too few events',
      { eventsInCity: 7, hasPlaces: false },
      { why: 'few_events', events: 7 },
    ],
    ['it is sold out', { hasPlaces: false, missing: ['poster' as const] }, { why: 'sold_out' }],
    [
      'something is missing',
      { missing: ['poster' as const, 'address' as const] },
      { why: 'missing', parts: ['poster', 'address'] },
    ],
    [
      'two of the same organizer are there',
      {
        shelves: { weekend: [...four, event('x', 'us'), event('y', 'us')], picked: [], fresh: [] },
      },
      {
        why: 'yours',
        events: [
          { id: 'x', name: 'Event x' },
          { id: 'y', name: 'Event y' },
        ],
      },
    ],
    [
      'others fill it that start earlier',
      { shelves: { weekend: [...four, event('later', 'them', 3)], picked: [], fresh: [] } },
      { why: 'full', events: 4 },
    ],
    [
      'the shelf itself is not there',
      { shelves: { weekend: [], picked: [], fresh: four } },
      { why: 'short' },
    ],
    [
      'there would be no shelf either with a poster, in a small city',
      {
        eventsInCity: 10,
        missing: ['poster' as const],
        shelves: { weekend: [], picked: [], fresh: [] },
      },
      { why: 'short' },
    ],
    [
      'a poster would bring it forward, in a small city',
      { eventsInCity: 10, missing: ['poster' as const] },
      { why: 'missing', parts: ['poster'] },
    ],
  ])('says when %s', (_, more, miss) => {
    expect(explainShelfPlace({ ...seen, ...more })?.miss).toEqual(miss);
  });
});
