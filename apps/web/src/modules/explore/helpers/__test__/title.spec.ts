import { describe, expect, it } from 'vitest';
import { NO_FILTERS } from '@/modules/explore/helpers/filters';
import {
  aboutList,
  countInWords,
  fewInWords,
  titleParts,
  titleText,
} from '@/modules/explore/helpers/title';
import type { Filters } from '@/modules/explore/types/explore';

const WEDNESDAY = Date.parse('2026-12-23T12:00:00+05:30');
const partsOf = (filters: Partial<Filters>, city: string | null = null) =>
  titleParts({ ...NO_FILTERS, ...filters }, city, WEDNESDAY);
const sentence = (filters: Partial<Filters>, city?: string) =>
  partsOf(filters, city)
    .map(({ before, words }) => before + words)
    .join('');

describe('the title', () => {
  it.each<[Partial<Filters>, string | undefined, string]>([
    [{}, undefined, "What's on across India, any day"],
    [{ city: 'pune' }, 'Pune', "What's on in Pune, any day"],
    [{ category: 'comedy' }, undefined, 'Comedy across India, any day'],
    [
      { category: 'nightlife', city: 'Goa', when: 'weekend' },
      'Goa',
      'Parties and nightlife in Goa, this weekend',
    ],
    [{ type: 'treks', city: 'Pune' }, 'Pune', 'Treks and hikes near Pune, any day'],
    [
      { category: 'outdoors', city: 'Pune', when: 'weekend' },
      'Pune',
      'Outdoor activities near Pune, this weekend',
    ],
    [
      { category: 'festival', when: { from: '2030-02-01', to: '2030-02-28' } },
      undefined,
      'Festivals across India, in February 2030',
    ],
    [
      { category: 'music', when: { from: '2030-02-01', to: '2030-02-28' } },
      undefined,
      'Music across India, 1 Feb to 28 Feb',
    ],
    [{ city: 'Goa', when: 'weekend' }, 'Goa', 'This weekend in Goa, all events'],
    [
      { category: 'music', when: { from: '2027-01-10', to: '2027-01-12' } },
      undefined,
      'Music across India, 10 Jan to 12 Jan',
    ],
    // An address can say anything, and we do not say it in large letters
    [{ city: 'Call 1800 000 now' }, undefined, "What's on somewhere, any day"],
  ])('of %o is a sentence', (filters, city, expected) => {
    expect(sentence(filters, city)).toBe(expected);
  });

  it('asks in which month a festival is, where they stand by month', () => {
    const words = titleParts({ ...NO_FILTERS, category: 'festival' }, null, WEDNESDAY, true).map(
      ({ before, words: said }) => before + said,
    );
    expect(words.join('')).toBe('Festivals across India, any month');
  });

  it('names the year of a month only when it is not the next one of that name', () => {
    const inMonth = (now: string) =>
      titleText(
        titleParts(
          { ...NO_FILTERS, category: 'festival', when: { from: '2030-02-01', to: '2030-02-28' } },
          null,
          Date.parse(now),
        ),
      );
    expect([inMonth('2029-01-20T12:00:00+05:30'), inMonth('2029-12-24T12:00:00+05:30')]).toEqual([
      'Festivals, in February 2030',
      'Festivals, in February',
    ]);
  });

  it('marks what was not chosen', () => {
    expect(partsOf({ category: 'comedy' }).map(({ part, set }) => [part, set])).toEqual([
      ['what', true],
      ['where', false],
      ['when', false],
    ]);
  });

  it('leaves out what was not chosen where nobody can press it', () => {
    expect(titleText(partsOf({}))).toBe("What's on");
    expect(titleText(partsOf({ category: 'comedy', city: 'Pune' }, 'Pune'))).toBe('Comedy in Pune');
    expect(titleText(partsOf({ when: 'today', city: 'Pune' }, 'Pune'))).toBe('Today in Pune');
  });
});

describe('what stands under it', () => {
  it('says what a category is about, and which days are meant', () => {
    expect(aboutList({ category: 'food', when: 'today' }, WEDNESDAY)).toContain('Long tables');
    expect(aboutList({ category: null, when: 'today' }, WEDNESDAY)).toBe('Wed 23 December 2026');
    expect(aboutList({ category: null, when: 'weekend' }, WEDNESDAY)).toBe(
      'Sat 26 December 2026 to Sun 27 December 2026',
    );
    expect(aboutList({ category: null, when: null }, WEDNESDAY)).toBeNull();
  });

  it('says who chose what was picked, and what a list by month is for', () => {
    expect(aboutList({ category: null, when: null, picked: true }, WEDNESDAY)).toBe(
      'Chosen by a person. Nobody paid for it.',
    );
    expect(aboutList({ category: 'festival', when: null }, WEDNESDAY, true)).toContain(
      'month by month',
    );
  });

  it('counts events and cities, and says the order', () => {
    const cities = [
      { name: 'Goa', events: 1000 },
      { name: 'Pune', events: 240 },
    ];
    const many = {
      total: 1240,
      cities,
      categories: [],
      types: [],
      languages: [],
      settings: [],
      forChildren: 0,
      months: [],
      prices: null,
    };
    expect(countInWords(many, { city: null, sort: 'soonest' })).toBe(
      '1,240 events in 2 cities, soonest first',
    );
    expect(countInWords(many, { city: 'Goa', sort: 'price' })).toBe(
      '1,240 events, lowest price first',
    );
    expect(countInWords({ ...many, total: 1 }, { city: null, sort: 'new' })).toBe('1 event');
    expect(countInWords({ ...many, total: 0 }, { city: null, sort: 'new' })).toBe('No events');
  });

  it('says more where there are only a few', () => {
    expect(fewInWords(1, 'Jaipur', true)).toBe(
      'One event in Jaipur right now. New ones show here as soon as they go on sale.',
    );
    expect(fewInWords(5, 'Jaipur', true)).toBe(
      '5 events in Jaipur, soonest first. More from other cities below.',
    );
    expect(fewInWords(5, 'Jaipur', false)).toBe('5 events in Jaipur, soonest first.');
  });
});
