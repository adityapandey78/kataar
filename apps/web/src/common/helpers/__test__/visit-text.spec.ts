import { describe, expect, it } from 'vitest';
import type { Visit } from '@kataar/shared';
import {
  validUntilText,
  durationText,
  outingSummary,
  outingTimes,
  venueTerm,
  visitFacts,
} from '@/common/helpers/visit-text';

const NOTHING: Visit = {
  level: null,
  included: [],
  notIncluded: [],
  bring: [],
  weather: null,
  openingHours: null,
  setting: null,
  forChildren: null,
};
const TREK = { type: 'treks', category: 'outdoors', isPass: false } as const;
const all: Visit = {
  ...NOTHING,
  level: 'easy',
  included: ['Bus from Pune', 'breakfast'],
  notIncluded: ['Lunch'],
  bring: ['2 litres of water'],
  weather: 'goes_ahead',
  openingHours: 'Every day',
};

describe('what somebody has to know who comes', () => {
  it('is, for an outing, how hard it is, what is included, what to bring and the weather', () => {
    expect(visitFacts({ ...TREK, ...all })).toEqual([
      { term: 'How hard', name: 'Easy', text: expect.stringContaining('10 floors of stairs') },
      { term: 'Included', text: 'Bus from Pune, breakfast' },
      { term: 'Not included', text: 'Lunch' },
      { term: 'Bring', text: '2 litres of water' },
      { term: 'If the weather is bad', text: 'Goes ahead in rain. Dress for it.' },
    ]);
  });

  it('is, for a class, whom it is for, and never the weather', () => {
    expect(
      visitFacts({ type: 'cooking', category: 'workshop', ...all, level: 'beginners' }).map(
        ({ term, name }) => name ?? term,
      ),
    ).toEqual(['Beginners welcome', 'Included', 'Not included', 'Bring']);
  });

  it('is, for an exhibition, when it is open, and nothing for a concert', () => {
    expect(visitFacts({ type: 'art-and-photography', category: 'exhibition', ...all })).toEqual([
      { term: 'Open', text: 'Every day' },
    ]);
    expect(visitFacts({ type: 'hip-hop', category: 'music', ...all })).toEqual([]);
  });

  it('leaves out what nobody said, and a level of another type', () => {
    expect(visitFacts({ ...TREK, ...NOTHING })).toEqual([]);
    expect(visitFacts({ ...TREK, ...NOTHING, level: 'advanced' })).toEqual([]);
  });
});

describe('the times of an outing', () => {
  it('are when to be there and when everybody is back, with its day when that is another one', () => {
    const day = {
      ...TREK,
      startsAt: '2027-01-02T05:30:00+05:30',
      endsAt: '2027-01-02T18:00:00+05:30',
    };
    expect(outingTimes(day, 'Asia/Kolkata')).toEqual([
      { term: 'Be there at', text: '5:30 am. We leave on time.' },
      { term: 'Back by', text: 'About 6:00 pm, at the meeting point' },
    ]);
    expect(
      outingTimes({ ...day, endsAt: '2027-01-03T10:00:00+05:30' }, 'Asia/Kolkata')[1]?.text,
    ).toBe('About 10:00 am on Sun 3 Jan, at the meeting point');
    expect(outingTimes({ ...day, endsAt: null }, 'Asia/Kolkata')).toHaveLength(1);
    expect(outingTimes({ ...day, type: 'cooking', category: 'workshop' }, 'Asia/Kolkata')).toEqual(
      [],
    );
  });

  it('are, for a trek through the night, of one night', () => {
    const night = {
      ...TREK,
      startsAt: '2027-01-02T23:30:00+05:30',
      endsAt: '2027-01-03T05:30:00+05:30',
    };
    expect(outingTimes(night, 'Asia/Kolkata').map(({ text }) => text)).toEqual([
      '11:30 pm. We leave on time.',
      'About 5:30 am, at the meeting point',
    ]);
    expect(durationText(night, 'Asia/Kolkata')).toBe('6 hours');
  });

  it('are none for a pass, which begins and ends with the first and the last of several', () => {
    expect(
      outingTimes(
        {
          ...TREK,
          isPass: true,
          startsAt: '2027-03-02T05:30:00+05:30',
          endsAt: '2027-03-16T16:00:00+05:30',
        },
        'Asia/Kolkata',
      ),
    ).toEqual([]);
  });
});

describe('a ticket for an exhibition', () => {
  const show = {
    type: 'art-and-photography',
    category: 'exhibition',
    isPass: false,
    startsAt: '2027-01-02T11:00:00+05:30',
    endsAt: '2027-02-14T19:00:00+05:30',
  } as const;
  it('is good for one visit until its last day', () => {
    expect(validUntilText(show, 'Asia/Kolkata')).toBe('Sun 14 Feb');
  });
  it('says nothing of the kind for one day, for a pass, or for a festival', () => {
    expect(
      [
        { ...show, endsAt: null },
        { ...show, isPass: true },
        { ...show, type: 'music-festivals' as const, category: 'festival' as const },
      ].map((event) => validUntilText(event, 'Asia/Kolkata')),
    ).toEqual([null, null, null]);
  });
});

it('calls the venue a meeting point where people take part', () => {
  expect([
    venueTerm(TREK),
    venueTerm({ type: 'cooking', category: 'workshop' }),
    venueTerm({ type: 'plays', category: 'theatre' }),
  ]).toEqual(['Meet at', 'Meet at', 'Venue']);
});

describe('how long an outing takes', () => {
  const zone = 'Asia/Kolkata';
  it.each([
    ['2027-01-02T04:30:00+05:30', '2027-01-02T12:30:00+05:30', '8 hours'],
    ['2027-01-02T06:00:00+05:30', '2027-01-02T07:00:00+05:30', '1 hour'],
    ['2027-01-02T06:00:00+05:30', '2027-01-02T08:35:00+05:30', '2.5 hours'],
    // A night in a tent is no matter of hours
    ['2027-01-02T16:00:00+05:30', '2027-01-03T10:00:00+05:30', '2 days'],
  ])('from %s to %s is %s', (startsAt, endsAt, words) => {
    expect(durationText({ startsAt, endsAt }, zone)).toBe(words);
  });

  it('is not said when it does not say when it ends', () => {
    expect(durationText({ startsAt: '2027-01-02T04:30:00+05:30', endsAt: null }, zone)).toBeNull();
  });
});

describe('the words of an outing on its card', () => {
  const event = {
    level: 'easy',
    isPass: false,
    minAge: 12,
    startsAt: '2027-01-02T04:30:00+05:30',
    endsAt: '2027-01-02T12:30:00+05:30',
    venue: { timezone: 'Asia/Kolkata' },
  } as const;
  it('are how hard it is, how long it takes and from which age', () => {
    expect(outingSummary(event)).toEqual(['Easy', '8 hours', 'From 12 years']);
    expect(outingSummary({ ...event, minAge: null, endsAt: null })).toEqual(['Easy']);
  });
  it('say of a pass for several no hours, or it would read like one outing of two weeks', () => {
    expect(outingSummary({ ...event, isPass: true, endsAt: '2027-01-16T16:00:00+05:30' })).toEqual([
      'Easy',
      'From 12 years',
    ]);
  });
  it('are none for anything else', () => {
    expect(outingSummary({ ...event, level: null })).toEqual([]);
  });
});
