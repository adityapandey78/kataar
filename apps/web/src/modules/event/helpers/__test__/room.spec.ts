import { describe, expect, it } from 'vitest';
import {
  getPollDelay,
  isRoomGone,
  mayBeInside,
  canEnter,
  countMisses,
  calculatePeoplePerMinute,
  placeForDraw,
  roomStep,
  toEntryRefusal,
} from '@/modules/event/helpers/room';
import type { RoomKnowledge } from '@/modules/event/types/helpers';

const NOW = Date.parse('2027-01-02T06:30:00Z');
const at = (seconds: number) => new Date(NOW + seconds * 1000).toISOString();
const room = (
  change: Partial<NonNullable<RoomKnowledge['view']>> = {},
): NonNullable<RoomKnowledge['view']> => ({
  state: 'open',
  opensAt: at(-60),
  called: 100,
  commitment: '',
  draw: { seed: 's', size: 500 },
  now: at(0),
  ...change,
});
const known = (change: Partial<RoomKnowledge> = {}): RoomKnowledge => ({
  isBuyerKnown: true,
  hasJoined: true,
  isTurnOver: false,
  view: room(),
  position: 340,
  turn: null,
  peoplePerMinute: null,
  ...change,
});
const step = (change: Partial<RoomKnowledge>, now = NOW) => roomStep(known(change), now);
const seen = (...samples: [seconds: number, called: number][]) =>
  samples.map(([seconds, called]) => ({ at: NOW + seconds * 1000, called }));
const opensIn = (seconds: number) => room({ state: 'waiting', opensAt: at(seconds), draw: null });
const enters = (change: Partial<RoomKnowledge>) => canEnter(step(change), 100);
/** Answers without a room, one after the other. */
const after = (...statuses: (number | null)[]) =>
  statuses.reduce<number>((misses, status) => countMisses(status, misses), 0);
const inSeconds = (view: RoomKnowledge['view'], chance: number, now = NOW) =>
  getPollDelay(view, now, chance) / 1000;

describe('a place that this device has kept', () => {
  it('is for one draw, and worth nothing in another', () => {
    const place = { place: 'signed', number: 7 };
    const drawn = placeForDraw(place, 'first')!;
    expect(drawn).toEqual({ ...place, draw: 'first' });
    expect(placeForDraw(drawn, 'first')).toBe(drawn);
    expect(placeForDraw(drawn, 'second')).toBeNull();
  });
});

describe('where a buyer stands with a waiting room', () => {
  it('is not known before the session and the room have answered', () => {
    expect(step({ isBuyerKnown: false, hasJoined: false })).toEqual({ name: 'asking' });
    expect(step({ view: null })).toEqual({ name: 'asking' });
    expect(step({ view: room({ state: 'closed' }) })).toEqual({ name: 'asking' }); // until the page says so itself
  });

  it('is outside until they join, whatever the room does', () => {
    for (const view of [null, room({ state: 'waiting' }), room()]) {
      expect(step({ hasJoined: false, view })).toEqual({ name: 'outside', soldOut: false });
    }
    expect(step({ hasJoined: false, view: room({ state: 'sold_out' }) })).toEqual({
      name: 'outside',
      soldOut: true,
    });
  });

  it('is the lobby before the opening, and the draw at the opening', () => {
    const view = room({ state: 'waiting', opensAt: at(60), draw: null, called: 0 });
    expect(step({ view, position: null })).toEqual({ name: 'lobby' });
    expect(step({ view, position: null }, NOW + 60_000)).toEqual({ name: 'drawing' });
    // Open, but the browser has not worked out the position yet
    expect(step({ position: null })).toEqual({ name: 'drawing' });
  });

  it('is a place in the queue, with everyone who is called before them', () => {
    expect(step({})).toEqual({ name: 'line', number: 340, ahead: 239, minutes: null });
    expect(step({ position: 101 })).toMatchObject({ ahead: 0 });
    expect(step({ peoplePerMinute: 60 })).toMatchObject({ minutes: 4 });
    expect(step({ position: 102, peoplePerMinute: 600 })).toMatchObject({ minutes: 1 });
  });

  it('does not guess a wait of more than half a day', () => {
    expect(step({ position: 1_000_000, peoplePerMinute: 10 })).toMatchObject({ minutes: 99_990 });
  });

  it('is their turn once their position is called', () => {
    expect(step({ position: 100 })).toEqual({ name: 'called' });
  });

  it('is inside until their time is up, and over after it', () => {
    const turn = { admission: 'a', expiresAt: at(600) };
    expect(step({ position: 100, turn })).toEqual({ name: 'inside', until: at(600) });
    // What the room says meanwhile is about the others
    expect(step({ position: 100, turn, view: room({ state: 'sold_out' }) })).toEqual({
      name: 'inside',
      until: at(600),
    });
    expect(step({ position: 100, turn }, NOW + 600_000)).toEqual({ name: 'over' });
    expect(step({ hasJoined: false, isTurnOver: true })).toEqual({ name: 'over' });
  });

  it('is a place that is kept while everything is sold', () => {
    const view = room({ state: 'sold_out' });
    expect(step({ view })).toEqual({ name: 'sold_out', number: 340, ahead: 239 });
    // Called, and the last ticket went before they came in
    expect(step({ view, position: 90 })).toEqual({ name: 'sold_out', number: 90, ahead: 0 });
    expect(step({ view, position: null })).toEqual({ name: 'drawing' });
  });
});

describe('coming in', () => {
  it('is for whoever was called, also while nothing is free: their turn may be running, or over', () => {
    expect(enters({ position: 100 })).toBe(true);
    expect(enters({ position: 100, view: room({ state: 'sold_out' }) })).toBe(true);
    expect(enters({ position: 101 })).toBe(false);
    expect(enters({ position: 101, view: room({ state: 'sold_out' }) })).toBe(false);
    expect(enters({ position: 100, turn: { admission: 'a', expiresAt: at(600) } })).toBe(false);
  });

  it('may have happened already for whoever comes back: what they had picked is kept until the page knows', () => {
    const maybe = (change: Partial<RoomKnowledge>) => mayBeInside(step(change), 100);
    expect(
      [
        { isBuyerKnown: false },
        { view: null },
        { position: null },
        { position: 100 },
        { position: 100, view: room({ state: 'sold_out' }) },
      ].map(maybe),
    ).toEqual([true, true, true, true, true]);
    expect(
      [
        { position: 101 },
        { position: 101, view: room({ state: 'sold_out' }) },
        { hasJoined: false },
        { isTurnOver: true },
        { view: opensIn(60) },
      ].map(maybe),
    ).toEqual([false, false, false, false, false]);
  });

  it.each([
    ['room.place_used', 'turn_over'],
    ['room.place_refused', 'place_lost'],
    ['room.closed', 'try_again'],
    ['room.full', 'try_again'],
    ['room.not_called', 'try_again'],
    ['room.unavailable', 'try_again'],
    ['rate_limited', 'try_again'],
    [null, 'try_again'],
  ])('after the answer %s means %s', (code, meaning) => {
    expect(toEntryRefusal(code)).toBe(meaning);
  });
});

describe('a room that is not there any more', () => {
  it('is gone after three such answers in a row, and not while the gate has trouble', () => {
    expect(isRoomGone(after(404, 404, 404))).toBe(true);
    expect(isRoomGone(after(404, 404))).toBe(false);
    expect(isRoomGone(after(404, 404, 503, 404))).toBe(false);
    expect(isRoomGone(after(503, 503, 503, 503))).toBe(false);
    expect(isRoomGone(after(null, null, null))).toBe(false); // no connection
  });
});

describe('how fast the queue moves', () => {
  it('is people called a minute, between the first and the last look', () => {
    expect(calculatePeoplePerMinute(seen([0, 100], [15, 130], [30, 200]))).toBe(200);
  });

  it('is unknown after too short a look, and while nobody is called', () => {
    for (const samples of [
      [],
      seen([0, 100]),
      seen([0, 100], [5, 200]),
      seen([0, 100], [60, 100]),
    ]) {
      expect(calculatePeoplePerMinute(samples)).toBeNull();
    }
  });
});

describe('when to ask the waiting room again', () => {
  it('is seldom long before the opening, and right after it', () => {
    expect(inSeconds(opensIn(3600), 0)).toBe(30);
    expect(inSeconds(opensIn(10), 0)).toBe(10);
    expect(inSeconds(opensIn(10), 1)).toBe(12);
    expect(inSeconds(opensIn(-1), 0)).toBe(1);
    // The organizer has just opened sales, and the gate hears of it in a moment
    expect(getPollDelay(opensIn(3600), NOW, 0, true)).toBe(1_000);
  });

  it('is every few seconds while people are called, and slower when all is sold', () => {
    expect(inSeconds(room(), 0)).toBe(4);
    expect(inSeconds(room({ state: 'sold_out' }), 0)).toBe(10);
    expect(inSeconds(null, 0)).toBe(2);
  });

  it('is not the same moment for everyone', () => {
    for (const view of [
      null,
      room(),
      room({ state: 'sold_out' }),
      room({ state: 'waiting', opensAt: at(5) }),
    ]) {
      expect(inSeconds(view, 1)).toBeGreaterThan(inSeconds(view, 0));
    }
  });
});
