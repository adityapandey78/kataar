import { describe, expect, it } from 'vitest';
import { type Place, readCursor, writeCursor } from '@/modules/discover/domain/cursor.js';

const place: Place = { now: new Date(1_800_000_000_000), value: 49_900, startsAt: new Date(1_800_100_000_000), id: '019b2f6c-0c5e-7d3a-8a53-0f5a4f3e2d1c' };

describe('where a list goes on', () => {
  it('comes back as it was written', () => {
    expect(readCursor(writeCursor('price', place), 'price')).toEqual(place);
  });

  it('takes any moment an event can begin at', () => {
    const last = { ...place, startsAt: new Date('9998-12-31T00:00:00Z') };
    expect(readCursor(writeCursor('price', last), 'price')).toEqual(last);
    const running = { ...last, value: last.startsAt.getTime() };
    expect(readCursor(writeCursor('soonest', running), 'soonest')).toEqual(running);
  });

  it.each([
    ['of another order', writeCursor('price', place), 'soonest'],
    ['only an id', place.id, 'soonest'],
    ['with something behind it', `${writeCursor('new', place)}.1`, 'new'],
    ['with a moment that no calendar has', writeCursor('new', place).replace('1800100000000', '99999999999999999'), 'new'],
    ['sorted by a moment that no database has', writeCursor('soonest', { ...place, value: 999_999_999_999_999 }), 'soonest'],
    ['with a price below nothing', writeCursor('price', { ...place, value: -1 }), 'price'],
    ['with a broken id', writeCursor('price', { ...place, id: 'x' }), 'price'],
    ['empty', '', 'soonest'],
  ] as const)('is refused when it is %s', (_what, text, sort) => {
    expect(readCursor(text, sort)).toBeNull();
  });
});
