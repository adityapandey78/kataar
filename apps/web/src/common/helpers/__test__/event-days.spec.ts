import { describe, expect, it } from 'vitest';
import {
  cardDatesText,
  eventDatesText,
  headlineDate,
  nightBeforeText,
  formerDatesText,
  eventTimeLines,
} from '@/common/helpers/event-days';

const zone = 'Asia/Kolkata';
const now = '2026-12-24T06:30:00.000Z';
const at = (local: string) => new Date(`${local}:00+05:30`).toISOString();
const event = (startsAt: string, endsAt: string | null = null) => ({
  startsAt: at(startsAt),
  endsAt: endsAt && at(endsAt),
});

describe('when an event is, in one line', () => {
  it.each([
    ['one evening', event('2027-01-02T19:30'), 'Sat 2 Jan, 7:30 pm'],
    [
      'one evening that says its end',
      event('2027-01-02T19:30', '2027-01-02T22:30'),
      'Sat 2 Jan, 7:30 pm',
    ],
    ['until after midnight', event('2026-12-31T21:00', '2027-01-01T02:00'), 'Thu 31 Dec, 9:00 pm'],
    ['begins after midnight', event('2027-01-01T00:30'), 'Fri 1 Jan, 12:30 am'],
    ['at noon', event('2027-01-02T12:00'), 'Sat 2 Jan, 12 noon'],
    [
      'several days of a month',
      event('2027-01-02T12:00', '2027-01-03T22:00'),
      'Sat 2 to Sun 3 Jan',
    ],
    [
      'several days, the last until 2 am',
      event('2027-01-02T12:00', '2027-01-04T02:00'),
      'Sat 2 to Sun 3 Jan',
    ],
    [
      'days of two months',
      event('2027-01-29T12:00', '2027-02-07T22:00'),
      'Fri 29 Jan to Sun 7 Feb',
    ],
    ['running', event('2026-12-20T11:00', '2027-02-14T19:00'), 'Until Sun 14 Feb'],
    ['on its last day', event('2026-12-20T11:00', '2026-12-24T19:00'), 'Until Thu 24 Dec'],
    ['on this very evening', event('2026-12-24T11:00', '2026-12-24T14:00'), 'Thu 24 Dec, 11:00 am'],
    ['a year ahead', event('2028-01-15T19:00'), 'Sat 15 Jan 2028, 7:00 pm'],
    [
      'days a year ahead',
      event('2027-12-30T19:00', '2028-01-02T19:00'),
      'Thu 30 Dec 2027 to Sun 2 Jan 2028',
    ],
    ['over', event('2026-12-05T19:00', '2026-12-05T22:00'), 'Sat 5 Dec 2026, 7:00 pm'],
    [
      'over, of several days',
      event('2026-12-05T19:00', '2026-12-06T22:00'),
      'Sat 5 to Sun 6 Dec 2026',
    ],
  ])('%s', (_case, times, words) => {
    expect(eventDatesText(times, zone, now)).toBe(words);
  });
});

describe('when an event is, on its page and its tickets', () => {
  const lines = (startsAt: string, endsAt: string | null, doorsAt: string | null = null) =>
    eventTimeLines({ ...event(startsAt, endsAt), doorsAt: doorsAt && at(doorsAt) }, zone);

  it('gives the day and the hours of one evening, with its doors', () => {
    expect(lines('2027-01-02T19:30', null)).toEqual(['Sat 2 Jan 2027', '7:30 pm']);
    expect(lines('2027-01-02T21:30', '2027-01-03T01:00', '2027-01-02T20:30')).toEqual([
      'Sat 2 Jan 2027',
      '9:30 pm to 1:00 am',
      'Doors open 8:30 pm',
    ]);
  });

  it('gives the first and the last moment of several days, on their real dates', () => {
    expect(lines('2027-01-02T12:00', '2027-01-04T01:00')).toEqual([
      'Sat 2 Jan 2027, 12 noon',
      'to Mon 4 Jan 2027, 1:00 am',
    ]);
  });
});

it('shows one day in large: the first, or the last once it runs', () => {
  expect(headlineDate(event('2027-01-02T19:30', '2027-01-02T22:30'), zone, now)).toEqual({
    day: '2',
    month: 'Jan',
    line: 'Sat, 7:30 pm',
  });
  expect(headlineDate(event('2027-01-02T12:00', '2027-01-04T01:00'), zone, now)).toEqual({
    day: '2',
    month: 'Jan',
    line: 'to Sun 3 Jan',
  });
  expect(headlineDate(event('2026-12-20T11:00', '2027-02-14T19:00'), zone, now)).toEqual({
    day: '14',
    month: 'Feb',
    line: 'Last day',
  });
});

it('looks back on an event', () => {
  expect(formerDatesText(event('2026-12-05T19:00', '2026-12-06T01:00'), zone)).toBe(
    'on Sat 5 Dec 2026',
  );
  expect(formerDatesText(event('2026-12-05T19:00', '2026-12-06T22:00'), zone)).toBe(
    'from Sat 5 to Sun 6 Dec 2026',
  );
});

it('names the night of an event that begins after midnight', () => {
  expect(nightBeforeText(at('2027-01-01T00:30'), zone)).toBe(
    'The night from Thu 31 Dec to Fri 1 Jan',
  );
  expect(nightBeforeText(at('2027-01-01T04:59'), zone)).not.toBeNull();
  expect(nightBeforeText(at('2027-01-01T05:00'), zone)).toBeNull();
  expect(nightBeforeText(at('2027-01-01T23:59'), zone)).toBeNull();
});

describe('when a series is, on a card', () => {
  const card = (
    dates: number,
    times: number,
    startsAt = '2027-01-02T19:30',
    endsAt: string | null = null,
  ) => ({
    ...event(startsAt, endsAt),
    venue: { timezone: zone },
    series: { id: 'trek', dates, times },
  });
  it.each([
    ['more dates, whose times are on its page', card(11, 0), 'Sat 2 Jan and 11 more dates'],
    ['one more', card(1, 3), 'Sat 2 Jan and 1 more date'],
    ['all left on one day', card(0, 2), 'Sat 2 Jan, 7:30 pm and 2 more times'],
    ['one more time', card(0, 1), 'Sat 2 Jan, 7:30 pm and 1 more time'],
    ['one date left', card(0, 0), 'Sat 2 Jan, 7:30 pm'],
    [
      'weekends',
      card(3, 0, '2027-01-02T08:00', '2027-01-03T18:00'),
      'Sat 2 to Sun 3 Jan and 3 more dates',
    ],
    ['no series', { ...card(0, 0), series: null }, 'Sat 2 Jan, 7:30 pm'],
  ])('%s', (_case, listed, words) => {
    expect(cardDatesText(listed, now)).toBe(words);
  });

  it('beside its day says the time, and how many more', () => {
    expect(cardDatesText(card(10, 0, '2027-01-02T04:30'), now, { omitDay: true })).toBe(
      '4:30 am and 10 more dates',
    );
    expect(cardDatesText(card(0, 2), now, { omitDay: true })).toBe('7:30 pm and 2 more times');
  });
});
