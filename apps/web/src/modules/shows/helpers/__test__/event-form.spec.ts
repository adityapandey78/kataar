import { describe, expect, it } from 'vitest';
import { momentAt, wallClock } from '@/common/helpers/wall-clock';
import { createFirstBatchRows } from '@/modules/shows/helpers/batch-form';
import { recreateEventRequest, toEventBody } from '@/modules/shows/helpers/event-body';
import {
  copyEventForm,
  createSeasonPassForm,
  getPlacesLeftForPass,
} from '@/modules/shows/helpers/event-copies';
import { findFirstUnfinishedStep, validateStep } from '@/modules/shows/helpers/event-errors';
import { EMPTY_EVENT, toEventForm } from '@/modules/shows/helpers/event-form';
import { getStartMoment } from '@/modules/shows/helpers/form-times';
import { validateOpening } from '@/modules/shows/helpers/opening-form';
import { createPerson } from '@/modules/shows/helpers/people-form';
import { minorToPrice, priceToMinor } from '@/modules/shows/helpers/price';
import {
  calculateMaxRevenue,
  changeMaxTickets,
  restorePrices,
  ticketLimitText,
  toTicketTypes,
} from '@/modules/shows/helpers/ticket-form';
import { SOMETHING_ELSE } from '@/modules/shows/helpers/type-choice';
import { NO_VISIT_ANSWERS } from '@/modules/shows/helpers/visit-form';
import type { BatchRow, EventBody, EventForm } from '@/modules/shows/types/helpers';
import type { Setup } from '@/modules/shows/types/services';

const section = (id: string, name: string, capacity: number) => ({
  id,
  name,
  kind: 'general_admission' as const,
  capacity,
});
const venue = {
  id: 'v',
  name: 'Hall',
  city: 'Pune',
  address: null,
  timezone: 'Asia/Kolkata',
  capacity: 350,
  hasMap: false,
  sections: [section('a', 'Floor', 200), section('b', 'Left', 100), section('c', 'Right', 50)],
};
const now = Date.parse('2026-12-23T10:00:00Z');
const form: EventForm = {
  ...EMPTY_EVENT,
  name: ' Trial ',
  type: 'stand-up',
  date: '2027-01-10',
  time: '19:30',
  venueId: 'v',
  tickets: {
    a: { name: 'Floor', price: '1,800' },
    b: { name: 'Sides', price: '900.50' },
    c: { name: 'sides ', price: '900.5' },
  },
};
const PICTURE = { id: 'p', width: 800, height: 1000, sizes: [], shareUrl: '' };
const VIDEO = { id: 'f', width: 1280, height: 720, seconds: 42, url: '', stillUrl: '' };
const entry = <T extends { name: string; pictureId: string | null }>({
  pictureId,
  ...rest
}: T) => ({
  ...rest,
  id: rest.name,
  picture: pictureId === null ? null : { ...PICTURE, id: pictureId },
});
/** The draft the API keeps of what it was sent. */
const savedAs = (body: EventBody): Setup => ({
  ...NO_VISIT_ANSWERS,
  ...body,
  performers: body.performers.map(entry),
  sponsors: body.sponsors.map(entry),
  poster: body.posterId === null ? null : { ...PICTURE, id: body.posterId },
  video: body.videoId === null ? null : { ...VIDEO, id: body.videoId, words: body.videoWords },
  type: body.type ?? null,
  suggestedType: body.suggestedType ?? null,
  category: 'other',
  description: body.description ?? null,
  minAge: body.minAge ?? null,
  allAges: body.allAges,
  terms: body.terms ?? null,
  endsAt: body.endsAt ?? null,
  doorsAt: body.doorsAt ?? null,
  salesOpenAt: body.salesOpenAt ?? null,
  salesEndAt: body.salesEndAt ?? null,
  maxTicketsPerPerson: body.maxTicketsPerPerson ?? null,
  id: 'e',
  seriesId: null,
  isPass: false,
  sectionLimits: body.sectionLimits,
  status: 'draft',
  onExplore: body.onExplore ?? true,
  explore: { state: 'shown', reason: null },
  stoppedBecause: null,
  publishedAt: null,
  cancelledAt: null,
  createdAt: '',
  version: 'v1',
  ticketTypes: body.ticketTypes.map((type) => ({
    ...type,
    id: type.name,
    batches: type.batches ?? [],
  })),
});
const later = (opensDate: string | null, opensTime: string | null) => ({
  opensLater: true,
  opensDate,
  opensTime,
});
const openingWrong = (opening: Parameters<typeof validateOpening>[0]) =>
  validateOpening(opening, getStartMoment(form, 'Asia/Kolkata'), 'Asia/Kolkata', now);

describe('the video of an event', () => {
  it('is sent with what is said in it, and comes back as it was', () => {
    const body = toEventBody({ ...form, video: VIDEO, videoWords: ' See you. ' }, venue);
    expect(body).toMatchObject({ videoId: 'f', videoWords: 'See you.' });
    expect(toEventForm(savedAs(body), venue)).toMatchObject({
      video: { id: 'f' },
      videoWords: 'See you.',
    });
  });

  it('is left out by saying so, and not by saying nothing', () => {
    expect(toEventBody(form, venue)).toMatchObject({ videoId: null, videoWords: null });
  });
});

describe('what a buyer has to know', () => {
  const rules = {
    ...form,
    minAge: ' 18 ',
    languages: ['hi', 'en'] as const,
    terms: ' No re-entry. ',
  };

  it('is sent, and comes back as it was typed', () => {
    const body = toEventBody({ ...rules, languages: [...rules.languages] }, venue);
    expect(body).toMatchObject({ minAge: 18, languages: ['hi', 'en'], terms: 'No re-entry.' });
    expect(toEventForm(savedAs(body), venue)).toMatchObject({
      minAge: '18',
      languages: ['hi', 'en'],
      terms: 'No re-entry.',
    });
  });

  it('is an age, all ages, or something nobody has said yet', () => {
    const body = toEventBody({ ...form, allAges: true }, venue);
    expect([body.allAges, toEventForm(savedAs(body), venue).allAges]).toEqual([true, true]);
    expect(toEventBody(form, venue)).toMatchObject({ allAges: false });
  });

  it('may be left out', () => {
    expect(toEventBody(form, venue)).not.toHaveProperty('minAge');
    expect(toEventBody(form, venue)).not.toHaveProperty('terms');
  });

  it.each(['0', '100', '12.5', 'eighteen'])('has no youngest age of "%s"', (minAge) => {
    expect(validateStep('details', { ...form, minAge }, venue, now)).toEqual({
      minAge: 'Use a number from 1 to 99.',
    });
  });
});

describe('prices', () => {
  it.each([
    ['1800', 180_000],
    ['₹1,800', 180_000],
    ['19.99', 1_999],
    ['1.1', 110],
    ['0', 0],
    ['1', 100],
    ['500000', 50_000_000],
    ['5,00,000.01', null],
    ['0.50', null],
    ['1.999', null],
    ['-5', null],
    ['1e3', null],
    ['free', null],
    ['', null],
  ])('reads %s', (typed, minor) => {
    expect(priceToMinor(typed)).toBe(minor);
  });

  it('are written back as they would be typed', () => {
    expect([0, 180_000, 1_999, 5].map(minorToPrice)).toEqual(['0', '1800', '19.99', '0.05']);
  });
});

describe('one price for all, taken back', () => {
  const before = { a: { name: 'Floor', price: '2500' }, b: { name: 'Sides', price: '900' } };
  const forAll = {
    a: { name: 'Floor', price: '2500' },
    b: { name: 'Sides', price: '2500' },
    c: { name: 'Right', price: '2500' },
  };

  it('gives every section the price it had, or none', () => {
    expect(restorePrices(forAll, before, '2500')).toEqual({
      ...before,
      c: { name: 'Right', price: '' },
    });
  });

  it('keeps every price and name typed since', () => {
    const since = {
      a: { name: 'Floor', price: '3000' },
      b: { name: 'Balcony', price: '2500' },
      c: { name: 'Right', price: '1' },
    };
    expect(restorePrices(since, before, '2500')).toEqual({
      ...since,
      b: { name: 'Balcony', price: '900' },
    });
  });
});

describe('the time at the venue', () => {
  it('does not depend on the device, and holds over a change to summer time', () => {
    expect(getStartMoment(form, 'Asia/Kolkata')).toBe(Date.parse('2027-01-10T14:00:00Z'));
    expect(momentAt('2027-03-28', '00:30', 'Europe/London')).toBe(
      Date.parse('2027-03-28T00:30:00Z'),
    );
    expect(momentAt('2027-03-28', '12:00', 'Europe/London')).toBe(
      Date.parse('2027-03-28T11:00:00Z'),
    );
    expect(wallClock('2027-01-10T14:00:00Z', 'Asia/Kolkata')).toEqual({
      date: '2027-01-10',
      time: '19:30',
    });
  });
});

describe('tickets', () => {
  it('join the sections that share a name', () => {
    expect(
      toTicketTypes(form, venue).map(({ name, priceMinor, sections }) => [
        name,
        priceMinor,
        sections.length,
      ]),
    ).toEqual([
      ['Floor', 180_000, 1],
      ['Sides', 90_050, 2],
    ]);
    expect(calculateMaxRevenue(toTicketTypes(form, venue))).toBe(200 * 180_000 + 150 * 90_050);
  });

  it('need a name and one price each', () => {
    expect(validateStep('tickets', form, venue, now)).toEqual({});
    const invalidForm = {
      ...form,
      tickets: {
        a: { name: '', price: '5' },
        b: { name: 'Sides', price: '900' },
        c: { name: 'Sides', price: '800' },
      },
    };
    expect(validateStep('tickets', invalidForm, venue, now)).toEqual({
      'ticket:a': 'Name this ticket.',
      'price:c': '"Sides" has two prices. Give them different names, or the same price.',
    });
    expect(validateStep('tickets', { ...form, tickets: {} }, venue, now)['price:a']).toBe(
      'Type a price, or 0 for free.',
    );
    expect(validateStep('tickets', { ...form, tickets: {}, free: true }, venue, now)).toEqual({});
  });

  it('are at most fifty kinds', () => {
    const large = {
      ...venue,
      sections: Array.from({ length: 51 }, (_, i) => section(`s${i}`, `Block ${i}`, 1)),
    };
    expect(validateStep('tickets', { ...form, free: true }, large, now).tickets).toContain(
      'at most 50',
    );
  });
});

describe('the most for one person', () => {
  it('starts as the most in one order, and never falls below it', () => {
    expect(toEventBody(form, venue)).toMatchObject({
      maxTicketsPerHold: 10,
      maxTicketsPerPerson: 10,
    });
    expect(changeMaxTickets(form, 11)).toEqual({ maxTickets: 11, maxPerPerson: 11 });
    expect(changeMaxTickets({ ...form, maxPerPerson: 20 }, 11)).toEqual({
      maxTickets: 11,
      maxPerPerson: 20,
    });
    expect(changeMaxTickets(form, 4)).toEqual({ maxTickets: 4, maxPerPerson: 10 });
  });

  it('is left out without a limit, and is there again when the limit is switched back on', () => {
    const none = { ...form, maxPerPerson: 20, limitPerPerson: false };
    expect(toEventBody(none, venue)).not.toHaveProperty('maxTicketsPerPerson');
    expect(toEventBody({ ...none, limitPerPerson: true }, venue)).toHaveProperty(
      'maxTicketsPerPerson',
      20,
    );
  });

  it('stays off in a draft without one, and can be switched on there', () => {
    const { maxTicketsPerPerson: _limit, ...body } = toEventBody(
      { ...form, maxTickets: 12 },
      venue,
    );
    const opened = toEventForm(savedAs(body), venue);
    expect(toEventBody(opened, venue)).toEqual(body);
    expect(toEventBody({ ...opened, limitPerPerson: true }, venue)).toEqual({
      ...body,
      maxTicketsPerPerson: 12,
    });
  });

  it('is said beside the most in one order, with and without a limit', () => {
    expect(ticketLimitText(10, 20)).toBe('Up to 10 tickets in one order and 20 per person.');
    expect(ticketLimitText(1, 1)).toBe('Up to 1 ticket in one order and 1 per person.');
    expect(ticketLimitText(10, null)).toBe(
      'Up to 10 tickets in one order, with no limit per person.',
    );
  });
});

describe('the opening of sales', () => {
  it('needs a day and a time only when it is later', () => {
    expect(openingWrong({ ...later(null, null), opensLater: false })).toEqual({});
    expect(openingWrong(later(null, null))).toEqual({
      opensDate: 'Choose the day sales open.',
      opensTime: 'Choose the time sales open.',
    });
    expect(openingWrong(later('2027-01-02', '12:00'))).toEqual({});
  });

  it('lies between now and the start, by the clock at the venue', () => {
    expect(openingWrong(later('2026-12-23', '15:30'))).toEqual({
      opensTime: 'That time has passed. Choose a later one.',
    });
    expect(openingWrong(later('2026-12-23', '15:31'))).toEqual({});
    expect(openingWrong(later('2027-01-10', '19:29'))).toEqual({});
    expect(openingWrong(later('2027-01-10', '19:30'))).toEqual({
      opensTime: 'Sales must open before the event starts.',
    });
  });

  it('keeps the tickets from being finished while it is wrong', () => {
    expect(
      validateStep('tickets', { ...form, ...later('2027-01-10', '20:00') }, venue, now),
    ).toHaveProperty('opensTime');
    expect(
      findFirstUnfinishedStep('review', { ...form, ...later(null, '12:00') }, venue, now),
    ).toBe('tickets');
  });
});

describe('the steps', () => {
  it('open the first one that is not finished', () => {
    expect(findFirstUnfinishedStep(null, form, venue, now)).toBe('details');
    expect(findFirstUnfinishedStep('review', form, venue, now)).toBe('review');
    expect(findFirstUnfinishedStep('review', form, null, now)).toBe('venue');
    expect(findFirstUnfinishedStep('tickets', { ...form, name: ' ' }, venue, now)).toBe('details');
    expect(findFirstUnfinishedStep('nonsense', form, venue, now)).toBe('details');
  });

  it('refuse a time that has passed', () => {
    expect(
      validateStep('details', { ...form, date: '2026-12-23', time: '15:30' }, venue, now),
    ).toEqual({ time: 'That time has passed. Choose a later one.' });
    expect(Object.keys(validateStep('details', EMPTY_EVENT, null, now))).toEqual([
      'name',
      'type',
      'date',
      'time',
    ]);
  });
});

describe('who is on stage', () => {
  const people = {
    performers: [
      {
        ...createPerson(),
        key: 'Meera',
        id: 'Meera',
        name: 'Meera',
        role: 'Sitar',
        picture: PICTURE,
      },
    ],
    sponsors: [],
  };

  it('comes back from a draft as it was typed, with its id', () => {
    expect(toEventForm(savedAs(toEventBody({ ...form, people }, venue)), venue).people).toEqual(
      people,
    );
  });

  it('holds the details back while two fields say the same name', () => {
    const twice = {
      ...people,
      performers: [...people.performers, { ...createPerson(), key: 'again', name: 'meera' }],
    };
    expect(validateStep('details', { ...form, people: twice }, venue, now)).toEqual({
      'person:again': 'Two fields say the same name.',
    });
  });
});

describe('what the API is sent', () => {
  it('is trimmed, in paise, and without an empty description', () => {
    expect(toEventBody(form, venue)).toEqual({
      allAges: false,
      endIsGuess: true,
      venueId: 'v',
      name: 'Trial',
      type: 'stand-up',
      languages: [],
      setting: null,
      forChildren: null,
      startsAt: '2027-01-10T14:00:00.000Z',
      endsAt: '2027-01-10T17:00:00.000Z',
      posterId: null,
      videoId: null,
      videoWords: null,
      holdTtlSeconds: 480,
      maxTicketsPerHold: 10,
      maxTicketsPerPerson: 10,
      waitingRoom: false,
      onExplore: true,
      performers: [],
      sponsors: [],
      sectionLimits: [],
      ticketTypes: [
        { name: 'Floor', priceMinor: 180_000, currency: 'INR', sectionIds: ['a'] },
        { name: 'Sides', priceMinor: 90_050, currency: 'INR', sectionIds: ['b', 'c'] },
      ],
    });
  });

  it('has the answers to the questions of its type, and is filled again with them', () => {
    const trek = {
      ...form,
      type: 'treks',
      visit: {
        ...form.visit,
        level: 'easy',
        bring: 'water, shoes',
        weather: 'may_move',
        openingHours: 'Every day',
      },
    } as const;
    const body = toEventBody(trek, venue);
    expect(body).toMatchObject({ level: 'easy', bring: ['water', 'shoes'], weather: 'may_move' });
    // It is asked for no opening hours, so it says nothing about any
    expect(body).not.toHaveProperty('openingHours');
    expect(toEventBody(toEventForm(savedAs(body), venue), venue)).toEqual(body);
    expect(validateStep('details', { ...form, type: 'trade-fairs' }, venue, now)).toEqual({
      openingHours: 'Tell people when it is open.',
    });
    expect(validateStep('venue', trek, null, now)).toEqual({
      venue: 'Say where people should meet.',
    });
  });

  it('has a word of the organizer when no type fits, and asks for that word', () => {
    const own = { ...form, type: SOMETHING_ELSE, ownType: ' Kite flying ' } as const;
    const body = toEventBody(own, venue);
    expect(body).toMatchObject({ suggestedType: 'Kite flying' });
    expect(body).not.toHaveProperty('type');
    expect(toEventBody(toEventForm(savedAs(body), venue), venue)).toEqual(body);
    expect(validateStep('details', own, venue, now)).toEqual({});
    expect(validateStep('details', { ...own, ownType: ' ' }, venue, now)).toEqual({
      ownType: 'Tell us in a word or two what it is.',
    });
  });

  it('asks again what a draft is that was made before there were types', () => {
    const old = toEventForm(
      { ...savedAs(toEventBody(form, venue)), type: null, category: 'music' },
      venue,
    );
    expect(validateStep('details', old, venue, now)).toEqual({
      type: 'Choose what it is, so buyers can find it.',
    });
  });

  it.each([
    ['Asia/Kolkata', '2027-01-01T06:30:00.000Z'],
    ['Asia/Dubai', '2027-01-01T08:00:00.000Z'],
  ])(
    'comes back as the same form, and is sent unchanged again, for a venue in %s',
    (timezone, salesOpenAt) => {
      const there = { ...venue, timezone };
      const body = toEventBody(
        {
          ...form,
          poster: PICTURE,
          about: 'Two halves',
          opensLater: true,
          opensDate: '2027-01-01',
          opensTime: '12:00',
          waitingRoom: true,
          maxPerPerson: 20,
          onExplore: false,
        },
        there,
      );
      expect(body).toMatchObject({
        posterId: 'p',
        salesOpenAt,
        waitingRoom: true,
        maxTicketsPerPerson: 20,
        onExplore: false,
      });
      expect(toEventBody(toEventForm(savedAs(body), there), there)).toEqual(body);
    },
  );
});

describe('fewer places than a standing section has', () => {
  const fewer = { ...form, placeLimits: { a: '150', b: '100', c: ' ' } };

  it('are sold, counted and sent, and all of them when nothing or everything is typed', () => {
    expect(
      toTicketTypes(fewer, venue).map(({ sections }) => sections.map(({ capacity }) => capacity)),
    ).toEqual([[150], [100, 50]]);
    expect(toEventBody(fewer, venue).sectionLimits).toEqual([{ sectionId: 'a', places: 150 }]);
    expect(toEventForm(savedAs(toEventBody(fewer, venue)), venue).placeLimits).toEqual({
      a: '150',
    });
  });

  it('are a number from one to what the section has', () => {
    const errorsWithLimit = (places: string) =>
      validateStep('tickets', { ...form, placeLimits: { a: places } }, venue, now);
    for (const places of ['0', '201', 'many']) {
      expect(errorsWithLimit(places)).toEqual({ 'places:a': 'Type a number from 1 to 200.' });
    }
    for (const places of ['', '1', '200']) {
      expect(errorsWithLimit(places)).toEqual({});
    }
  });

  it('are not for seats, which have rows and numbers', () => {
    const seated = {
      ...venue,
      sections: [{ ...venue.sections[0]!, kind: 'reserved' as const }, ...venue.sections.slice(1)],
    };
    expect(toEventBody(fewer, seated).sectionLimits).toEqual([]);
  });
});

describe('a series', () => {
  it('is sent as the first date with the others behind it, and one date without any', () => {
    const series: EventForm = {
      ...form,
      shape: 'series',
      date: '2027-01-02',
      time: '06:00',
      weekdays: [5],
      until: '2027-01-16',
    };
    expect(validateStep('details', series, venue, now)).toEqual({});
    expect(toEventBody(series, venue)).toMatchObject({
      startsAt: '2027-01-02T00:30:00.000Z',
      moreDates: [
        { startsAt: '2027-01-09T00:30:00.000Z' },
        { startsAt: '2027-01-16T00:30:00.000Z' },
      ],
    });
    expect(toEventBody(form, venue)).not.toHaveProperty('moreDates');
  });

  it('has a pass that begins with the first date, ends with the last and has no price yet', () => {
    const date = savedAs(
      toEventBody({ ...form, placeLimits: { a: '150', b: '80', c: '49' } }, venue),
    );
    const dates = [
      { startsAt: '2027-01-10T14:00:00.000Z', endsAt: '2027-01-10T17:00:00.000Z' },
      { startsAt: '2027-01-19T14:00:00.000Z', endsAt: '2027-01-19T19:30:00.000Z' },
    ];
    const pass = createSeasonPassForm(date, venue, dates);
    expect(pass).toMatchObject({
      name: 'Season pass: Trial',
      shape: 'days',
      date: '2027-01-10',
      time: '19:30',
      lastDay: '2027-01-19',
      endTime: '01:00',
      placeLimits: { a: '50', b: '20', c: '1' },
      onExplore: false,
      type: 'stand-up',
    });
    expect(Object.values(pass.tickets).map(({ price }) => price)).toEqual(['', '', '']);
  });

  it('has no pass where the dates sell every place of a section', () => {
    expect(
      getPlacesLeftForPass(
        savedAs(toEventBody({ ...form, placeLimits: { a: '150', b: '80' } }, venue)),
        venue,
      ),
    ).toBeNull();
    expect(getPlacesLeftForPass(savedAs(toEventBody(form, venue)), venue)).toBeNull();
  });
});

describe('another event like this one', () => {
  const full: EventForm = {
    ...form,
    about: 'Bring a torch.',
    minAge: '18',
    languages: ['hi'],
    terms: 'No re-entry.',
    poster: PICTURE,
    video: VIDEO,
    videoWords: 'See you there!',
    doorsTime: '18:30',
    endTime: '23:00',
    salesEnd: 'set',
    salesEndDate: '2027-01-09',
    salesEndTime: '12:00',
    ...later('2027-01-02', '12:00'),
    waitingRoom: true,
    onExplore: false,
    placeLimits: { a: '120' },
    people: {
      performers: [{ ...createPerson(), name: 'Asha Rao', role: 'Vocals', picture: PICTURE }],
      sponsors: [{ ...createPerson(), name: 'Chai Co', link: 'https://chai.example' }],
    },
  };
  const setup = savedAs(toEventBody(full, venue));

  it('keeps all but the days, which are asked for', () => {
    const copy = copyEventForm(setup, venue);
    expect(validateStep('details', copy, venue, now)).toEqual({ date: 'Choose a date.' });
    // Whoever plays elsewhere next time is taken off the bill here, and the first event keeps them
    expect(copy.people).toMatchObject({
      performers: [{ name: 'Asha Rao', role: 'Vocals', picture: PICTURE }],
      sponsors: [{ name: 'Chai Co', link: 'https://chai.example' }],
    });
    const chosen = { ...copy, date: '2027-02-07' };
    expect(validateStep('tickets', chosen, venue, now)).toEqual({
      opensDate: 'Choose the day sales open.',
      salesEndDate: 'Choose the day sales end.',
    });
    const { startsAt, endsAt, doorsAt, salesOpenAt, salesEndAt, ...same } = toEventBody(
      full,
      venue,
    );
    expect(
      toEventBody(
        { ...chosen, people: full.people, opensDate: '2027-01-30', salesEndDate: '2027-02-06' },
        venue,
      ),
    ).toEqual({
      ...same,
      // Four weeks on, at the same times of day
      ...Object.fromEntries(
        Object.entries({ startsAt, endsAt, doorsAt, salesOpenAt, salesEndAt }).map(
          ([field, at]) => [field, new Date(Date.parse(at!) + 28 * 86_400_000).toISOString()],
        ),
      ),
    });
  });

  it('asks for both days of a festival', () => {
    const festival = savedAs(
      toEventBody({ ...form, shape: 'days', lastDay: '2027-01-12', endTime: '22:00' }, venue),
    );
    expect(
      Object.keys(validateStep('details', copyEventForm(festival, venue), venue, now)),
    ).toEqual(['date', 'lastDay']);
  });

  it('sells in the same batches, whose days are asked for as well', () => {
    const [early, regular] = createFirstBatchRows() as [BatchRow, BatchRow];
    const batches = {
      b: [
        {
          ...early,
          price: '700',
          quantity: '40',
          ends: true,
          endsDate: '2027-01-05',
          endsTime: '18:00',
        },
        { ...regular, opensLater: true, opensDate: '2027-01-06', opensTime: '10:00' },
      ],
    };
    const inBatches = savedAs(toEventBody({ ...full, batches }, venue));
    const copy = {
      ...copyEventForm(inBatches, venue),
      date: '2027-02-07',
      opensDate: '2027-01-30',
      salesEndDate: '2027-02-06',
    };
    expect(validateStep('tickets', copy, venue, now)).toEqual({
      'batch:b:0.endsDate': 'Choose the day it ends.',
      'batch:b:1.opensDate': 'Choose the day it opens.',
    });
    const [first, last] = copy.batches.b as [BatchRow, BatchRow];
    const again = toEventBody(
      {
        ...copy,
        batches: {
          b: [
            { ...first, endsDate: '2027-02-02' },
            { ...last, opensDate: '2027-02-03' },
          ],
        },
      },
      venue,
    );
    expect(again.ticketTypes[1]!.batches).toEqual([
      {
        name: 'Early bird',
        priceMinor: 70_000,
        quantity: 40,
        opensAt: null,
        endsAt: '2027-02-02T12:30:00.000Z',
      },
      {
        name: 'Regular',
        priceMinor: 90_050,
        quantity: null,
        opensAt: '2027-02-03T04:30:00.000Z',
        endsAt: null,
      },
    ]);
    // Undo after deleting the draft asks nothing: it is the same event
    expect(savedAs(recreateEventRequest(inBatches))).toEqual(inBatches);
  });

  it('sells as many places as the first, and none of its limits in another venue', () => {
    expect(calculateMaxRevenue(toTicketTypes(copyEventForm(setup, venue), venue))).toBe(
      120 * 180_000 + 150 * 90_050,
    );
    expect(toEventBody(full, { ...venue, sections: [section('z', 'Lawn', 10)] })).toHaveProperty(
      'sectionLimits',
      [],
    );
  });

  it('is made just as it was after it was deleted', () => {
    expect(savedAs(recreateEventRequest(setup))).toEqual(setup);
    // Also what only another type is asked, because it may be that type again
    const trek: Setup = {
      ...setup,
      type: 'treks',
      level: 'fitness',
      included: ['guide'],
      notIncluded: ['the bus'],
      bring: ['2 litres of water'],
      weather: 'may_move',
      openingHours: '6 am to 6 pm',
      setting: 'outdoors',
      forChildren: false,
    };
    expect(savedAs(recreateEventRequest(trek))).toEqual(trek);
    expect(
      recreateEventRequest({ ...setup, type: null, suggestedType: null, category: 'comedy' }),
    ).toMatchObject({ category: 'comedy' });
  });
});

describe('tickets in batches', () => {
  const batches = {
    b: createFirstBatchRows().map((row, index) =>
      index === 0 ? { ...row, price: '700', quantity: '100' } : row,
    ),
    c: createFirstBatchRows(),
  };

  it('are sent with the ticket, and come back under its first section', () => {
    const body = toEventBody({ ...form, batches }, venue);
    expect(
      body.ticketTypes.map((type) =>
        type.batches?.map(({ name, priceMinor }) => [name, priceMinor]),
      ),
    ).toEqual([
      undefined,
      [
        ['Early bird', 70_000],
        ['Regular', 90_050],
      ],
    ]);
    expect(Object.keys(toEventForm(savedAs(body), venue).batches)).toEqual(['b']);
  });

  it('are checked beside the ticket they belong to, and only while it has a price', () => {
    const cheap = {
      ...form,
      batches: { b: batches.b.with(0, { ...batches.b[0]!, price: '', quantity: '150' }) },
    };
    expect(Object.keys(validateStep('tickets', cheap, venue, now))).toEqual([
      'batch:b:0.price',
      'batch:b:0.quantity',
    ]);
    expect(validateStep('tickets', { ...cheap, free: true }, venue, now)).toEqual({});
    expect(toEventBody({ ...cheap, free: true }, venue).ticketTypes[1]).not.toHaveProperty(
      'batches',
    );
  });

  it('say beside the price of the ticket that its last batch may not cost less', () => {
    const dear = { ...form, batches: { b: batches.b.with(0, { ...batches.b[0]!, price: '950' }) } };
    expect(Object.keys(validateStep('tickets', dear, venue, now))).toEqual(['price:b']);
  });
});
