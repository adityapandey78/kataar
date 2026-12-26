import { describe, expect, it } from 'vitest';
import { EXPLORE_STATES, type ShelfMiss } from '@kataar/shared';
import {
  exploreStandingText,
  exploreSalesText,
  shelfText,
} from '@/modules/shows/helpers/explore-text';

describe('where an event stands with Explore', () => {
  it('gives the reason in the words of Kataar', () => {
    expect(
      exploreStandingText({ state: 'taken_off', reason: 'The venue does not know about it.' }, [
        'Music',
      ]).text,
    ).toMatch(/^The venue does not know about it\. Your link/);
    expect(
      exploreStandingText({ state: 'not_yet', reason: 'Nobody answered.' }, ['Music']).text,
    ).toMatch(/^Nobody answered\. Answer our email/);
  });

  it('names a place only for an event that is there', () => {
    const named = EXPLORE_STATES.filter((state) =>
      exploreStandingText({ state, reason: null }, ['Music']).text.includes('under Music'),
    );
    expect(named).toEqual(['shown']);
  });

  it('names every place people find it under, and says so when there is none', () => {
    const text = (places: string[], city: string | null) =>
      exploreStandingText({ state: 'shown', reason: null }, places, city).text;
    expect(text(['Festivals', 'Dance'], 'Hampi')).toBe(
      'Buyers find it under Festivals, Dance and Hampi.',
    );
    expect(text(['Music'], 'Pune')).toBe('Buyers find it under Music and Pune.');
    expect(text(['Music'], null)).toBe('Buyers find it under Music.');
    expect(text([], 'Pune')).toBe('In the full list and under Pune, but under no category.');
    expect(text([], null)).toBe('In the full list, but under no category.');
  });

  it('says that the link works, whenever Kataar keeps it off', () => {
    for (const state of ['waiting', 'not_yet', 'taken_off'] as const) {
      expect(exploreStandingText({ state, reason: 'Why.' }, []).text).toMatch(/link/);
    }
  });
});

describe('why an event does or does not stand on a shelf of its city', () => {
  const shelfTextFor = (miss: ShelfMiss | null, city: string | null = 'Pune') =>
    shelfText({ city, top: { shelf: 'weekend', miss } }, 'Sat 2 Jan');

  it.each([
    [null, 'On the shelf "This weekend", on the page of Pune.'],
    [
      { why: 'few_events', events: 3 },
      'Shelves show in a city from 8 events. Pune has 3 at the moment.',
    ],
    [
      { why: 'short' },
      '"This weekend" shows from 4 events, and there are not enough for it at the moment.',
    ],
    [
      { why: 'sold_out' },
      'Not on "This weekend", because it is sold out. It still stands in the full list.',
    ],
    [{ why: 'missing', parts: ['poster'] }, 'Not on "This weekend", because it has no poster.'],
    // As the API sends them
    [
      { why: 'missing', parts: ['poster', 'about', 'address'] },
      'Not on "This weekend", because it has no poster, address or description of at least 100 characters.',
    ],
    [
      {
        why: 'yours',
        events: [
          { id: '1', name: 'Didi' },
          { id: '2', name: 'Raga' },
        ],
      },
      'Not on "This weekend", because two of your events are there already: Didi and Raga.',
    ],
    [
      { why: 'full', events: 4 },
      'Not on "This weekend", because 4 events that start earlier fill it.',
    ],
    [{ why: 'full', events: 0 }, 'Not on "This weekend" yet. That can take a minute.'],
  ] satisfies [ShelfMiss | null, string][])('%o', (miss, expected) => {
    expect(shelfTextFor(miss)).toBe(expected);
  });

  it('names the shelf it could reach, or its days when there is none', () => {
    expect(
      shelfText({ city: 'Pune', top: { shelf: 'fresh', miss: { why: 'sold_out' } } }, 'Sat 2 Jan'),
    ).toMatch(/^Not on "New this week"/);
    expect(shelfText({ city: 'Pune', top: null }, 'Sat 2 Jan')).toBe(
      'Not on "This weekend", because it starts on Sat 2 Jan.',
    );
    // Sales can go on until the end, days after the start
    expect(shelfText({ city: 'Pune', top: null }, null)).toBe(
      'Not on "This weekend", because it has already begun.',
    );
    expect(shelfText({ city: 'Pune', top: { shelf: 'picked', miss: null } }, 'Sat 2 Jan')).toBe(
      'On the shelf "Picked by Kataar", on the page of Pune.',
    );
  });

  it('counts what Explore has done, once something is sold', () => {
    expect([exploreSalesText(0, 0), exploreSalesText(0, 40), exploreSalesText(12, 1_400)]).toEqual([
      null,
      '0 of 40 tickets sold began on Explore.',
      '12 of 1,400 tickets sold began on Explore.',
    ]);
  });
});
