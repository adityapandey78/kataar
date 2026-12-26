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
const empty = {
  weekend: [],
  picked: [],
  affordable: [],
  for_children: [],
  next_weekend: [],
  fresh: [],
  festivals: [],
  outdoors: [],
  in_language: [],
};
/** Of the weekend and new, complete, in a large city, and on no shelf. */
const seen = {
  event: mine,
  isOfWeekend: true,
  isNew: true,
  hasPlaces: true,
  missing: [],
  eventsInCity: 60,
  shelves: { ...empty, weekend: four, fresh: four },
};

describe('where an event stands on Explore', () => {
  it('is the shelf that people see it on', () => {
    expect(explainShelfPlace({ ...seen, shelves: { ...empty, weekend: [...four, mine] } })).toEqual(
      { shelf: 'weekend', miss: null },
    );
    expect(
      explainShelfPlace({ ...seen, shelves: { ...empty, weekend: four, fresh: [mine] } }),
    ).toEqual({ shelf: 'fresh', miss: null });
  });

  it('is any of them, and those that say what an event is are never held out to one that is on none', () => {
    expect(
      explainShelfPlace({ ...seen, shelves: { ...empty, weekend: four, festivals: [mine] } }),
    ).toEqual({ shelf: 'festivals', miss: null });
    const fitsNone = { ...seen, isOfWeekend: false, isNew: false };
    expect(
      explainShelfPlace({ ...fitsNone, shelves: { ...empty, picked: four, for_children: four } }),
    ).toBeNull();
  });

  it('is also where another date of its series stands', () => {
    const saturday = { ...event('first', 'us'), series: { id: 'trek' } };
    expect(
      explainShelfPlace({
        ...seen,
        event: { ...mine, seriesId: 'trek' },
        shelves: { ...empty, weekend: [saturday, ...four] },
      }),
    ).toEqual({ shelf: 'weekend', miss: null });
    expect(
      explainShelfPlace({
        ...seen,
        shelves: { ...empty, weekend: [saturday, ...four] },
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
        shelves: { ...empty, weekend: [...four, event('x', 'us'), event('y', 'us')] },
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
      { shelves: { ...empty, weekend: [...four, event('later', 'them', 3)] } },
      { why: 'full', events: 4 },
    ],
    ['the shelf itself is not there', { shelves: { ...empty, fresh: four } }, { why: 'short' }],
    [
      'there would be no shelf either with a poster, in a small city',
      {
        eventsInCity: 10,
        missing: ['poster' as const],
        shelves: empty,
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
