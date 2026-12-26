import { describe, expect, it } from 'vitest';
import type { Sales } from '@/common/types/services';
import { EMPTY_EVENT } from '@/modules/shows/helpers/event-form';
import {
  splitListingPoints,
  donePointText,
  toEndsAt,
  endTimeError,
  createListingFromForm,
  createListingFromSales,
  missingPointText,
} from '@/modules/shows/helpers/listing-check';
import { SOMETHING_ELSE } from '@/modules/shows/helpers/type-choice';
import type { EventForm } from '@/modules/shows/types/helpers';

const venue = {
  id: 'v',
  name: 'Hall',
  city: 'Pune',
  address: null,
  timezone: 'Asia/Kolkata',
  capacity: 200,
  hasMap: false,
  sections: [],
};
const form: EventForm = {
  ...EMPTY_EVENT,
  name: 'Trial',
  type: 'stand-up',
  date: '2027-01-10',
  time: '19:30',
  venueId: 'v',
};
const sales = {
  show: {
    startsAt: '2027-01-10T14:00:00.000Z',
    endsAt: '2027-01-10T17:00:00.000Z',
    salesEndAt: null,
    poster: null,
    venue: { name: 'Hall', timezone: 'Asia/Kolkata' },
  },
  doorsAt: null,
  endIsGuess: true,
  description: 'Short.',
  category: 'comedy',
  type: 'stand-up',
  suggestedType: null,
  minAge: null,
  allAges: false,
  languages: [],
  place: { venueId: 'v', city: 'Pune', address: null },
} as unknown as Sales;

describe('what a listing is missing', () => {
  it('is the same for a form and for the event it became', () => {
    const missing = (listing: ReturnType<typeof createListingFromForm>) =>
      splitListingPoints(listing).missing;
    expect(missing(createListingFromForm({ ...form, about: 'Short.' }, venue))).toEqual([
      'poster',
      'about',
      'address',
      'end',
      'age',
      'language',
    ]);
    expect(missing(createListingFromSales(sales))).toEqual([
      'poster',
      'about',
      'address',
      'end',
      'age',
      'language',
    ]);
  });

  it('is, for a trek, how hard it is and what happens in bad weather, or it is not on the page of outings', () => {
    const trek = {
      ...sales,
      category: 'outdoors',
      type: 'treks',
      level: null,
      weather: null,
    } as Sales;
    expect(splitListingPoints(createListingFromSales(trek)).missing).toEqual([
      'poster',
      'about',
      'address',
      'end',
      'age',
      'level',
      'weather',
    ]);
    expect(
      splitListingPoints(createListingFromForm({ ...form, type: 'treks' }, venue)).missing,
    ).toEqual(['poster', 'about', 'address', 'end', 'age', 'level', 'weather']);
    for (const point of ['level', 'weather'] as const) {
      expect(missingPointText(point, createListingFromSales(trek))).toContain(
        'without it this event is not on the page Outdoor activities',
      );
    }
    const said = createListingFromSales({ ...trek, level: 'fitness', weather: 'goes_ahead' });
    expect((['level', 'weather'] as const).map((point) => donePointText(point, said))).toEqual([
      'Needs fitness',
      'It goes ahead',
    ]);
  });

  it('says of each point what it is good for', () => {
    const words = (change: Partial<Sales>) =>
      splitListingPoints(createListingFromSales({ ...sales, ...change })).missing.map((point) =>
        missingPointText(point, createListingFromSales({ ...sales, ...change })),
      );
    expect(words({ type: null })).toEqual([
      'Say what it is, and people find it under the right category.',
      'Add a poster, and this event can stand on shelves such as "This weekend".',
      'Write at least 100 characters about it, and it can stand on shelves. Now: 6.',
      'Add the address, and it can stand on shelves and on Google.',
      'We guessed that it ends at 10:30 pm. Is that right?',
      'Say from which age, and nobody is turned away at the gate.',
      'Say in which language it is, and nobody buys the wrong evening.',
    ]);
    expect(
      missingPointText(
        'end',
        createListingFromSales({ ...sales, show: { ...sales.show, endsAt: null } }),
      ),
    ).toBe('Say when it ends. Buyers plan their way home by it.');
  });

  it('says of each point that is done what it is', () => {
    const whole = {
      ...form,
      about: 'x'.repeat(120),
      endTime: '23:00',
      minAge: '18',
      languages: ['hi' as const, 'en' as const],
    };
    const listing = createListingFromForm(whole, { ...venue, address: 'MG Road' });
    expect(splitListingPoints(listing).done.map((point) => donePointText(point, listing))).toEqual([
      'Stand-up',
      '120 characters',
      'MG Road',
      'Ends 11:00 pm',
      'From 18 years',
      'Hindi and English',
    ]);
    expect(donePointText('age', createListingFromForm({ ...form, allAges: true }, venue))).toBe(
      'All ages',
    );
    expect(
      donePointText(
        'type',
        createListingFromForm({ ...form, type: SOMETHING_ELSE, ownType: 'Kite flying' }, venue),
      ),
    ).toBe('Kite flying');
  });
});

describe('an end that is said on the page', () => {
  const { times, timezone } = createListingFromSales(sales);

  it('is the time at the venue, that night', () => {
    expect(toEndsAt(times, '23:15', timezone)).toBe('2027-01-10T17:45:00.000Z');
    expect(toEndsAt(times, '01:00', timezone)).toBe('2027-01-10T19:30:00.000Z');
  });

  it('comes after the start', () => {
    expect([
      endTimeError(times, '19:00', timezone),
      endTimeError(times, '22:00', timezone),
    ]).toEqual(['It ends before it starts. Check the time.', null]);
  });
});
