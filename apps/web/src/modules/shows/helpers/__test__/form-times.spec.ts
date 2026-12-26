import { describe, expect, it } from 'vitest';
import {
  getEndTime,
  getSalesEndChoice,
  NO_TIMES,
  toIso,
  toTimesBody,
  toTimesForm,
} from '@/modules/shows/helpers/form-times';
import { validateSalesEnd, validateTimes } from '@/modules/shows/helpers/time-errors';
import type { TimesForm } from '@/modules/shows/types/helpers';
import type { Setup } from '@/modules/shows/types/services';

const zone = 'Asia/Kolkata';
const now = Date.parse('2026-12-23T10:00:00Z');
const evening: TimesForm = { ...NO_TIMES, date: '2027-01-02', time: '19:30' };
const festival: TimesForm = {
  ...NO_TIMES,
  shape: 'days',
  date: '2027-01-02',
  time: '12:00',
  lastDay: '2027-01-03',
  endTime: '22:00',
};

it('writes a moment for the API, and nothing for one that is not chosen', () => {
  expect(toIso(now)).toBe('2026-12-23T10:00:00.000Z');
  expect(toIso(null)).toBeNull();
});

const errorsOf = (form: TimesForm) => validateTimes(form, zone, now);
const bodyOf = (form: TimesForm) => toTimesBody(form, zone);
const saved = (times: Partial<Setup>) =>
  toTimesForm(
    {
      startsAt: '2027-01-02T14:00:00.000Z',
      endsAt: null,
      endIsGuess: false,
      doorsAt: null,
      salesEndAt: null,
      ...times,
    },
    zone,
  );

describe('when one evening ends', () => {
  it('is three hours after its start, until somebody says so', () => {
    expect(getEndTime(evening)).toBe('22:30');
    expect(getEndTime({ ...evening, time: '22:15' })).toBe('01:15');
    expect(getEndTime({ ...evening, endTime: '23:00', time: '18:00' })).toBe('23:00');
    expect(getEndTime({ ...evening, time: null })).toBeNull();
  });

  it('is sent as a guess until then, and still is one when the draft is opened again', () => {
    expect(bodyOf(evening)).toEqual({
      startsAt: '2027-01-02T14:00:00.000Z',
      endsAt: '2027-01-02T17:00:00.000Z',
      endIsGuess: true,
    });
    expect(saved({ endsAt: '2027-01-02T17:00:00.000Z', endIsGuess: true }).endTime).toBeNull();
    expect(saved({ endsAt: '2027-01-02T17:00:00.000Z' }).endTime).toBe('22:30');
    // Of an organizer's own software, which guessed otherwise than we would
    expect(saved({ endsAt: '2027-01-02T16:00:00.000Z', endIsGuess: true }).endTime).toBe('21:30');
  });

  it.each([
    ['23:00', '2027-01-02T17:30:00.000Z'],
    ['01:00', '2027-01-02T19:30:00.000Z'], // that night
    ['05:59', '2027-01-03T00:29:00.000Z'],
  ])('at %s', (endTime, endsAt) => {
    expect(errorsOf({ ...evening, endTime })).toEqual({});
    expect(bodyOf({ ...evening, endTime })).toEqual({
      startsAt: '2027-01-02T14:00:00.000Z',
      endsAt,
      endIsGuess: false,
    });
  });

  it.each(['19:30', '19:00', '06:00'])('is not at %s', (endTime) => {
    expect(errorsOf({ ...evening, endTime })).toEqual({
      endTime: 'It ends before it starts. Check the time.',
    });
  });

  it('is the same morning for what starts after midnight', () => {
    expect(bodyOf({ ...evening, time: '02:00', endTime: '05:00' }).endsAt).toBe(
      '2027-01-01T23:30:00.000Z',
    );
    expect(errorsOf({ ...evening, time: '05:30', endTime: '05:00' })).toEqual({
      endTime: 'It ends before it starts. Check the time.',
    });
  });
});

describe('several days on one ticket', () => {
  it('end on the last of them, or in its night', () => {
    expect(errorsOf(festival)).toEqual({});
    expect(bodyOf(festival)).toEqual({
      startsAt: '2027-01-02T06:30:00.000Z',
      endsAt: '2027-01-03T16:30:00.000Z',
      endIsGuess: false,
      salesEndAt: '2027-01-03T16:30:00.000Z',
    });
    expect(bodyOf({ ...festival, endTime: '02:00' }).endsAt).toBe('2027-01-03T20:30:00.000Z');
  });

  it('need a last day and an end, which nobody can guess', () => {
    expect(errorsOf({ ...festival, lastDay: null, endTime: null })).toEqual({
      lastDay: 'Choose the last day.',
      endTime: 'Choose when it ends.',
    });
    for (const lastDay of ['2027-01-01', '2027-01-02']) {
      expect(errorsOf({ ...festival, lastDay })).toEqual({
        lastDay: 'The last day has to come after the first.',
      });
    }
    expect(errorsOf({ ...festival, lastDay: '2028-01-01' })).toEqual({});
    expect(errorsOf({ ...festival, lastDay: '2028-01-02' })).toEqual({
      lastDay: 'An event lasts a year at most.',
    });
  });

  it('forget their last day once it is one date again', () => {
    const one = { ...festival, shape: 'one' as const };
    expect(bodyOf(one)).toEqual({
      startsAt: '2027-01-02T06:30:00.000Z',
      endsAt: '2027-01-02T16:30:00.000Z',
      endIsGuess: false,
    });
  });
});

describe('several dates, a ticket for each', () => {
  const saturdays: TimesForm = {
    ...evening,
    shape: 'series',
    time: '06:00',
    weekdays: [5],
    until: '2027-01-16',
  };

  it('are sent as the first one and the others, all as long as the first', () => {
    expect(errorsOf(saturdays)).toEqual({});
    expect(bodyOf({ ...saturdays, endTime: '11:00', doorsTime: '05:30' })).toEqual({
      startsAt: '2027-01-02T00:30:00.000Z',
      endsAt: '2027-01-02T05:30:00.000Z',
      doorsAt: '2027-01-02T00:00:00.000Z',
      endIsGuess: false,
      moreDates: [
        {
          startsAt: '2027-01-09T00:30:00.000Z',
          endsAt: '2027-01-09T05:30:00.000Z',
          doorsAt: '2027-01-09T00:00:00.000Z',
        },
        {
          startsAt: '2027-01-16T00:30:00.000Z',
          endsAt: '2027-01-16T05:30:00.000Z',
          doorsAt: '2027-01-16T00:00:00.000Z',
        },
      ],
    });
  });

  it('begin with the first that takes place, also when that is not the first day or the first start time', () => {
    const play = {
      ...saturdays,
      date: '2026-12-30',
      time: '19:30',
      moreTimes: ['15:00'],
      until: '2027-01-02',
      endTime: '21:30',
    };
    expect(bodyOf(play)).toMatchObject({
      startsAt: '2027-01-02T09:30:00.000Z',
      endsAt: '2027-01-02T11:30:00.000Z',
      moreDates: [{ startsAt: '2027-01-02T14:00:00.000Z', endsAt: '2027-01-02T16:00:00.000Z' }],
    });
  });

  it('end their sales with the start or the end of each, and not at one moment for all', () => {
    expect(getSalesEndChoice({ ...saturdays, salesEnd: 'set' })).toBe('start');
    expect(bodyOf({ ...saturdays, salesEnd: 'end' })).toMatchObject({
      salesEndAt: '2027-01-02T03:30:00.000Z',
      moreDates: [
        { salesEndAt: '2027-01-09T03:30:00.000Z' },
        { salesEndAt: '2027-01-16T03:30:00.000Z' },
      ],
    });
  });

  it('say what is wrong with the dates, the end and the doors', () => {
    expect(errorsOf({ ...saturdays, until: null, endTime: '06:00', doorsTime: '07:00' })).toEqual({
      until: 'Choose the last date.',
      endTime: 'It ends before it starts. Check the time.',
      doorsTime: 'Doors have to open before the start.',
    });
  });

  it('are kept while another shape is chosen', () => {
    expect(bodyOf({ ...saturdays, shape: 'one' })).not.toHaveProperty('moreDates');
  });
});

describe('the doors', () => {
  it('open on the evening itself, or before midnight for what starts after it', () => {
    expect(bodyOf({ ...evening, doorsTime: '18:30' }).doorsAt).toBe('2027-01-02T13:00:00.000Z');
    expect(bodyOf({ ...evening, time: '00:30', doorsTime: '23:00' }).doorsAt).toBe(
      '2027-01-01T17:30:00.000Z',
    );
  });

  it('do not open after the start', () => {
    expect(errorsOf({ ...evening, doorsTime: '19:30' })).toEqual({});
    expect(errorsOf({ ...evening, doorsTime: '20:00' })).toEqual({
      doorsTime: 'Doors have to open before the start.',
    });
    expect(errorsOf({ ...evening, doorsTime: '07:30' })).toEqual({});
    expect(errorsOf({ ...evening, doorsTime: '07:15' })).toEqual({
      doorsTime: 'Doors can open 12 hours before the start at most.',
    });
  });
});

describe('the end of sales', () => {
  const at = (salesEndDate: string | null, salesEndTime: string | null) => ({
    ...evening,
    salesEnd: 'set' as const,
    salesEndDate,
    salesEndTime,
  });
  const salesEndErrorsOf = (form: TimesForm, opening: number | null = null) =>
    validateSalesEnd(form, zone, opening, now);

  it('is the start of one date and the end of several days, until somebody chooses', () => {
    expect(
      [
        evening,
        festival,
        { ...evening, salesEnd: 'end' as const },
        { ...festival, salesEnd: 'start' as const },
      ].map(getSalesEndChoice),
    ).toEqual(['start', 'end', 'end', 'start']);
    expect(bodyOf({ ...evening, salesEnd: 'end' }).salesEndAt).toBe('2027-01-02T17:00:00.000Z');
    expect(bodyOf({ ...festival, salesEnd: 'start' })).not.toHaveProperty('salesEndAt');
    expect(bodyOf(at('2027-01-01', '18:00')).salesEndAt).toBe('2027-01-01T12:30:00.000Z');
  });

  it('lies between the opening and the end of the event', () => {
    expect(salesEndErrorsOf(evening)).toEqual({});
    expect(salesEndErrorsOf(at(null, null))).toEqual({
      salesEndDate: 'Choose the day sales end.',
      salesEndTime: 'Choose the time sales end.',
    });
    expect(salesEndErrorsOf(at('2026-12-23', '15:30'))).toEqual({
      salesEndTime: 'That time has passed. Choose a later one.',
    });
    expect(salesEndErrorsOf(at('2027-01-02', '22:30'))).toEqual({});
    expect(salesEndErrorsOf(at('2027-01-02', '22:31'))).toEqual({
      salesEndTime: 'Sales have to end by the time the event ends.',
    });
    expect(salesEndErrorsOf(at('2027-01-01', '12:00'), Date.parse('2027-01-01T06:30:00Z'))).toEqual(
      {
        salesEndTime: 'Sales have to end after they open.',
      },
    );
  });
});

describe('a saved draft', () => {
  it.each([
    ['one evening', { ...evening, endTime: '01:00', doorsTime: '18:30' }],
    ['several days', { ...festival, endTime: '02:00' }],
    [
      'with an end of sales of its own',
      { ...festival, salesEnd: 'set' as const, salesEndDate: '2027-01-03', salesEndTime: '18:00' },
    ],
    ['that sells until its end', { ...evening, endTime: '23:00', salesEnd: 'end' as const }],
  ])('comes back as it was typed: %s', (_case, form) => {
    expect(saved(bodyOf(form) as Partial<Setup>)).toEqual(form);
  });

  it('from before events had an end is asked for one, with the usual guess', () => {
    expect(saved({})).toEqual(evening);
    expect(getEndTime(saved({}))).toBe('22:30');
  });
});
