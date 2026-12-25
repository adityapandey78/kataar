import { describe, expect, it } from 'vitest';
import { selectForShelf } from '@/modules/discover/domain/shelf.js';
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
          parts: days,
        }),
      ),
    ).toEqual(['a', 'b', 'c', 'd', 'sun']);
  });
});
