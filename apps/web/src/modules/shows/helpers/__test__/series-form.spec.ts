import { describe, expect, it } from 'vitest';
import {
  datesErrors,
  datesInWords,
  datesOf,
  NO_DATES,
  putIn,
  takeOut,
  withFirstDay,
  withoutTime,
  withTime,
} from '@/modules/shows/helpers/series-form';
import type { DatesForm } from '@/modules/shows/types/helpers';

const zone = 'Asia/Kolkata';
const now = Date.parse('2026-12-25T10:00:00Z');
const SATURDAY = 5;
const SUNDAY = 6;
/** Every Saturday at six, from 2 January to 20 March. */
const trek: DatesForm = {
  ...NO_DATES,
  date: '2027-01-02',
  time: '06:00',
  weekdays: [SATURDAY],
  until: '2027-03-20',
};
const play: DatesForm = {
  ...trek,
  time: '15:00',
  moreTimes: ['19:30'],
  weekdays: [SUNDAY, SATURDAY],
  until: '2027-01-10',
};
const wrong = (form: DatesForm, least?: number) => datesErrors(form, zone, now, least);

describe('the dates of a series', () => {
  it('are the days of the week that were chosen, both ends included', () => {
    const dates = datesOf(trek);
    expect(dates).toHaveLength(12);
    expect([dates[0], dates[1], dates.at(-1)]).toEqual([
      '2027-01-02 06:00',
      '2027-01-09 06:00',
      '2027-03-20 06:00',
    ]);
  });

  it('start with the first chosen weekday after the first day', () => {
    expect(datesOf({ ...trek, date: '2026-12-30' })[0]).toBe('2027-01-02 06:00');
  });

  it('have every start time on every day, in their order', () => {
    expect(datesOf(play)).toEqual([
      '2027-01-02 15:00',
      '2027-01-02 19:30',
      '2027-01-03 15:00',
      '2027-01-03 19:30',
      '2027-01-09 15:00',
      '2027-01-09 19:30',
      '2027-01-10 15:00',
      '2027-01-10 19:30',
    ]);
  });

  it('leave out what was taken out, and have what was added once', () => {
    const changed = {
      ...trek,
      without: ['2027-01-23 06:00'],
      extra: ['2027-01-26 06:00', '2027-01-02 06:00'],
    };
    expect(datesOf(changed)).toHaveLength(12);
    expect(datesOf(changed)).toContain('2027-01-26 06:00');
    expect(datesOf(changed)).not.toContain('2027-01-23 06:00');
  });

  it('can be single days without a pattern', () => {
    const three = {
      ...NO_DATES,
      date: '2027-02-03',
      time: '20:00',
      extra: ['2027-02-19 20:00', '2027-02-07 20:00'],
    };
    expect(datesOf(three)).toEqual(['2027-02-03 20:00', '2027-02-07 20:00', '2027-02-19 20:00']);
    expect(wrong(three)).toEqual({});
  });
});

describe('taking a date out', () => {
  it('forgets an added one, and leaves out one of the pattern', () => {
    const added = { ...trek, extra: ['2027-01-26 06:00'] };
    expect(datesOf({ ...added, ...takeOut(added, '2027-01-26 06:00') })).toEqual(datesOf(trek));
    expect(datesOf({ ...trek, ...takeOut(trek, '2027-01-23 06:00') })).toHaveLength(11);
    // One that was added and is in the pattern too is gone after one press
    const both = { ...trek, extra: ['2027-01-23 06:00'] };
    expect(datesOf({ ...both, ...takeOut(both, '2027-01-23 06:00') })).not.toContain(
      '2027-01-23 06:00',
    );
  });
});

describe('putting a date in', () => {
  it('takes one back that was taken out, or adds one beside the pattern', () => {
    const without = { ...trek, ...takeOut(trek, '2027-01-23 06:00') };
    expect({ ...without, ...putIn(without, '2027-01-23 06:00') }).toEqual(trek);
    expect(putIn(trek, '2027-01-26 06:00')).toEqual({ without: [], extra: ['2027-01-26 06:00'] });
  });
});

describe('another start time', () => {
  it('is also that of the dates that were taken out or added', () => {
    const changed = {
      ...trek,
      without: ['2027-01-23 06:00'],
      extra: ['2027-01-26 06:00', '2027-01-27 18:00'],
    };
    const later = { ...changed, ...withTime(changed, 0, '07:00') };
    expect(datesOf(later)).toHaveLength(13);
    expect(datesOf(later)).not.toContain('2027-01-23 07:00');
    expect(later.extra).toEqual(['2027-01-26 07:00', '2027-01-27 18:00']);
    expect({ ...play, ...withTime(play, 1, '20:00') }.moreTimes).toEqual(['20:00']);
  });

  it('can be taken away again', () => {
    expect(datesOf({ ...play, ...withoutTime(play, 1) })).toHaveLength(4);
  });
});

describe('the first day', () => {
  it('brings its day of the week along, until others are chosen', () => {
    const first = { ...NO_DATES, ...withFirstDay(NO_DATES, '2027-01-02') };
    expect(first.weekdays).toEqual([SATURDAY]);
    expect(withFirstDay(first, '2027-01-03').weekdays).toEqual([SUNDAY]);
    expect(withFirstDay({ ...first, weekdays: [0, SATURDAY] }, '2027-01-03').weekdays).toEqual([
      0,
      SATURDAY,
    ]);
  });
});

describe('the sentence that counts', () => {
  it.each<[string, Partial<DatesForm>, string]>([
    ['one weekday', {}, '12 dates: every Saturday, 6:00 am, from 2 January to 20 March.'],
    [
      'two weekdays, two times',
      play,
      '8 dates: every Saturday and Sunday, 3:00 pm and 7:30 pm, from 2 January to 10 January.',
    ],
    [
      'every day',
      { weekdays: [0, 1, 2, 3, 4, 5, 6], until: '2027-01-11' },
      '10 dates: every day, 6:00 am, from 2 January to 11 January.',
    ],
    [
      'over new year',
      { date: '2027-12-18', until: '2028-01-08' },
      '4 dates: every Saturday, 6:00 am, from 18 December 2027 to 8 January 2028.',
    ],
    [
      'one taken out, one added',
      { without: ['2027-01-23 06:00'], extra: ['2027-01-26 06:00'] },
      '12 dates: every Saturday, 6:00 am, from 2 January to 20 March, but not on 23 January, and also on 26 January.',
    ],
    [
      'many of both',
      {
        without: ['2027-01-09 06:00', '2027-01-16 06:00', '2027-01-23 06:00'],
        extra: ['2027-01-26 06:00', '2027-01-27 06:00', '2027-01-28 06:00'],
      },
      '12 dates: every Saturday, 6:00 am, from 2 January to 20 March, but not on 3 of them, and also on 3 other days.',
    ],
    [
      'single days',
      { weekdays: [], until: null, extra: ['2027-02-07 06:00'] },
      '2 dates: 2 January and 7 February.',
    ],
  ])('%s', (_what, change, says) => {
    expect(datesInWords({ ...trek, ...change })).toBe(says);
  });

  it('says nothing before there is a date', () => {
    expect(datesInWords(NO_DATES)).toBeNull();
    expect(datesInWords({ ...trek, until: null })).toBeNull();
  });
});

describe('what is wrong with a series', () => {
  it('is nothing with a trek and a play', () => {
    expect(wrong(trek)).toEqual({});
    expect(wrong(play)).toEqual({});
  });

  it('is what was not chosen', () => {
    expect(wrong(NO_DATES)).toEqual({
      date: 'Choose the first date.',
      time: 'Choose a start time.',
      weekdays: 'Choose at least one day of the week.',
    });
    expect(wrong({ ...trek, until: null })).toEqual({ until: 'Choose the last date.' });
    expect(wrong({ ...play, moreTimes: [null] })).toEqual({
      'time:1': 'Choose a start time, or take it out.',
    });
    expect(wrong({ ...play, moreTimes: ['15:00'] })).toEqual({
      'time:1': 'That start time is there already.',
    });
  });

  it('is a last date before the first, and a start that has passed', () => {
    expect(wrong({ ...trek, until: '2027-01-01' })).toEqual({
      until: 'The last date has to come after the first.',
    });
    expect(wrong({ ...trek, date: '2026-12-19' })).toEqual({
      time: 'That time has passed. Choose a later one.',
    });
  });

  it('is one date alone, or more than a series holds', () => {
    expect(wrong({ ...trek, until: '2027-01-08' })).toEqual({
      dates: 'A series needs at least 2 dates. For one, choose "One date" above.',
    });
    expect(wrong({ ...trek, until: '2027-01-08' }, 1)).toEqual({});
    expect(wrong({ ...trek, date: '2027-01-03', until: '2027-01-08' }, 1)).toEqual({
      dates: 'No date fits. Choose another day of the week, or a later last date.',
    });
    const everyDay = { ...trek, weekdays: [0, 1, 2, 3, 4, 5, 6] };
    expect(wrong({ ...everyDay, until: '2027-03-02' })).toEqual({});
    expect(wrong({ ...everyDay, until: '2027-03-03' })).toEqual({
      dates:
        'That is 61 dates. A series holds 60. Choose an earlier last date, and add more later.',
    });
  });
});
