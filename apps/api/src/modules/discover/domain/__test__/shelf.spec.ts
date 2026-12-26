import { describe, expect, it } from 'vitest';
import { SHELF_NAME, type ShelfName } from '@kataar/shared';
import { fillInTurn, fillShelves, selectForShelf } from '@/modules/discover/domain/shelf.js';
import type { Candidate } from '@/modules/discover/types/domain.js';

let made = 0;
/** One that has everything, each by an organizer of its own and an hour after the one before. */
const event = (id: string, more: Partial<Candidate> = {}): Candidate => ({
  id,
  seriesId: null,
  orgId: `org-${++made}`,
  startsAt: new Date(made * 3_600_000),
  hasPlaces: true,
  isComplete: true,
  ...more,
});
const ids = (events: Candidate[]) => events.map(({ id }) => id);
const shelf = { maxEvents: 5, requireComplete: false };

describe('who stands on a shelf', () => {
  it('is whoever starts first, and only as many as fit', () => {
    const [a, b, c, d, e, f] = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => event(id));
    expect(ids(selectForShelf([f!, d!, b!, a!, c!, e!], shelf))).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('is nobody when fewer than four would stand there', () => {
    const three = [event('a'), event('b'), event('c')];
    expect(selectForShelf(three, shelf)).toEqual([]);
    expect(ids(selectForShelf([...three, event('d')], shelf))).toEqual(['a', 'b', 'c', 'd']);
    expect(selectForShelf([...three, event('d', { hasPlaces: false })], shelf)).toEqual([]);
  });

  it('is at most two events of one organizer', () => {
    const same = { orgId: 'busy' };
    expect(
      ids(
        selectForShelf(
          [event('a', same), event('b', same), event('c', same), event('d'), event('e')],
          shelf,
        ),
      ),
    ).toEqual(['a', 'b', 'd', 'e']);
  });

  it('is one date of a series, and not Saturday and Sunday of the same', () => {
    const both = { seriesId: 'camp' };
    expect(
      ids(
        selectForShelf(
          [event('sat', both), event('sun', both), event('a'), event('b'), event('c')],
          shelf,
        ),
      ),
    ).toEqual(['sat', 'a', 'b', 'c']);
  });

  it('is first who has a poster, a description and an address, and in a large city nobody else', () => {
    const events = [
      event('bare', { isComplete: false }),
      ...['a', 'b', 'c', 'd', 'e'].map((id) => event(id)),
    ];
    expect(ids(selectForShelf(events.slice(0, 5), shelf))).toEqual(['bare', 'a', 'b', 'c', 'd']);
    expect(ids(selectForShelf(events, shelf))).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(ids(selectForShelf(events.slice(0, 5), { ...shelf, requireComplete: true }))).toEqual([
      'a',
      'b',
      'c',
      'd',
    ]);
  });

  it('is of each part only as many as it holds, so that Saturday leaves room for Sunday', () => {
    const saturday = ['a', 'b', 'c', 'd', 'e'].map((id) => event(id));
    const days = {
      partOf: ({ id }: Candidate) => (id === 'sun' ? 'sunday' : 'saturday'),
      maxEvents: 4,
    };
    expect(
      ids(
        selectForShelf([...saturday, event('sun')], {
          maxEvents: 8,
          requireComplete: false,
          parts: [days],
        }),
      ),
    ).toEqual(['a', 'b', 'c', 'd', 'sun']);
  });

  it('is of each city and each day only as many as both allow', () => {
    const events = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => event(id));
    const inPune = ({ id }: Candidate) => ('abc'.includes(id) ? 'Pune' : id);
    const early = ({ id }: Candidate) => ('abde'.includes(id) ? 'saturday' : 'sunday');
    expect(
      ids(
        selectForShelf([...events, event('g')], {
          ...shelf,
          parts: [
            { partOf: inPune, maxEvents: 2 },
            { partOf: early, maxEvents: 3 },
          ],
        }),
      ),
    ).toEqual(['a', 'b', 'd', 'f', 'g']);
  });
});

describe('shelves that are filled one after another', () => {
  const four = (letter: string) => [1, 2, 3, 4].map((n) => event(`${letter}${n}`));

  it('show each event once, and so each series', () => {
    const [a, b, c] = [four('a'), four('b'), four('c')];
    const saturday = event('sat', { seriesId: 'camp' });
    const sunday = event('sun', { seriesId: 'camp' });
    const filled = fillInTurn({
      first: { ...shelf, events: [saturday, ...a] },
      second: { ...shelf, events: [...a, sunday, ...b] },
      third: { ...shelf, events: c },
    });
    expect(ids(filled.first)).toEqual(['a1', 'a2', 'a3', 'a4', 'sat']);
    expect(ids(filled.second)).toEqual(['b1', 'b2', 'b3', 'b4']);
    expect(ids(filled.third)).toEqual(['c1', 'c2', 'c3', 'c4']);
  });

  it('take nothing from the others when they are too short to be shown', () => {
    const [a] = [four('a')];
    const filled = fillInTurn({
      short: { ...shelf, events: a.slice(0, 3) },
      long: { ...shelf, events: a },
    });
    expect([ids(filled.short), ids(filled.long)]).toEqual([[], ['a1', 'a2', 'a3', 'a4']]);
  });
});

describe('the shelves of a place', () => {
  const LARGE = 50;
  const at = (city: string, startsAt?: string) => ({
    venue: { city },
    ...(startsAt && { startsAt: new Date(startsAt) }),
  });
  /** Four that stand on this shelf whatever happens, after the one that is looked at. */
  const fill = (shelf: ShelfName) =>
    [1, 2, 3, 4].map((n) => ({
      ...event(`${shelf}-${n}`, { startsAt: new Date(`2027-03-0${n}T12:00:00Z`) }),
      ...at(`City ${n}`),
      shelf,
    }));

  it('are filled in the order that /explore/how promises', () => {
    const order = [
      SHELF_NAME.PICKED,
      SHELF_NAME.FOR_CHILDREN,
      SHELF_NAME.WEEKEND,
      SHELF_NAME.AFFORDABLE,
      SHELF_NAME.NEXT_WEEKEND,
      SHELF_NAME.FRESH,
      SHELF_NAME.FESTIVALS,
      SHELF_NAME.OUTDOORS,
      SHELF_NAME.IN_LANGUAGE,
    ];
    // Each fits its shelf and all that are filled later
    const fitting = order.flatMap((first, place) => {
      const one = event(`fits from ${first}`, { startsAt: new Date('2027-03-01T10:00:00Z') });
      return order.slice(place).map((shelf) => ({ ...one, ...at('Pune'), shelf }));
    });
    const shelves = fillShelves({
      total: LARGE,
      isAllOfIndia: false,
      candidates: [...fitting, ...order.flatMap(fill)],
    });
    const { picked, forChildren, weekend, affordable, nextWeekend } = shelves;
    const { fresh, festivals, outdoors, inLanguage } = shelves;
    expect(
      [
        picked,
        forChildren,
        weekend,
        affordable,
        nextWeekend,
        fresh,
        festivals,
        outdoors,
        inLanguage,
      ].map((shelf) => ids(shelf).filter((id) => id.startsWith('fits'))),
    ).toEqual(order.map((shelf) => [`fits from ${shelf}`]));
  });

  it('leave out what is not complete where there is enough to choose from, except what a person has picked', () => {
    const bare = [SHELF_NAME.PICKED, SHELF_NAME.FRESH].flatMap((shelf) =>
      fill(shelf).map((one) => ({ ...one, isComplete: false })),
    );
    const large = fillShelves({ total: LARGE, isAllOfIndia: false, candidates: bare });
    expect([large.picked.length, large.fresh.length]).toEqual([4, 0]);
    const small = fillShelves({ total: LARGE - 1, isAllOfIndia: false, candidates: bare });
    expect([small.picked.length, small.fresh.length]).toEqual([4, 4]);
  });

  it.each([SHELF_NAME.WEEKEND, SHELF_NAME.NEXT_WEEKEND, SHELF_NAME.FRESH])(
    'have two of one city at most for all of India, also on "%s"',
    (shelf) => {
      const hours = ['Kochi', 'Cochin', 'Kochi', 'Delhi', 'Indore'];
      const candidates = hours.map((city, hour) => ({
        ...event(`${city} ${hour}`),
        ...at(city, `2027-03-06T1${hour}:00:00Z`),
        shelf,
      }));
      const shown = (isAllOfIndia: boolean) => {
        const { weekend, nextWeekend, fresh } = fillShelves({
          total: 8,
          isAllOfIndia,
          candidates,
        });
        return ids([...weekend, ...nextWeekend, ...fresh]);
      };
      expect(shown(true)).toEqual(['Kochi 0', 'Cochin 1', 'Delhi 3', 'Indore 4']);
      expect(shown(false)).toContain('Kochi 2');
    },
  );
});
