import { describe, expect, it } from 'vitest';
import {
  endTimeOf,
  NO_TIMES,
  salesEndErrors,
  salesEndOf,
  timeErrors,
  timesFrom,
  timesToSend,
} from '@/modules/shows/helpers/form-times';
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
const wrong = (form: TimesForm) => timeErrors(form, zone, now);
const sent = (form: TimesForm) => timesToSend(form, zone);
const saved = (times: Partial<Setup>) =>
  timesFrom(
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
    expect(endTimeOf(evening)).toBe('22:30');
    expect(endTimeOf({ ...evening, time: '22:15' })).toBe('01:15');
    expect(endTimeOf({ ...evening, endTime: '23:00', time: '18:00' })).toBe('23:00');
    expect(endTimeOf({ ...evening, time: null })).toBeNull();
  });

  it('is sent as a guess until then, and still is one when the draft is opened again', () => {
    expect(sent(evening)).toEqual({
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
    expect(wrong({ ...evening, endTime })).toEqual({});
    expect(sent({ ...evening, endTime })).toEqual({
      startsAt: '2027-01-02T14:00:00.000Z',
      endsAt,
      endIsGuess: false,
    });
  });

  it.each(['19:30', '19:00', '06:00'])('is not at %s', (endTime) => {
    expect(wrong({ ...evening, endTime })).toEqual({
      endTime: 'It ends before it starts. Check the time.',
    });
  });

  it('is the same morning for what starts after midnight', () => {
    expect(sent({ ...evening, time: '02:00', endTime: '05:00' }).endsAt).toBe(
      '2027-01-01T23:30:00.000Z',
    );
    expect(wrong({ ...evening, time: '05:30', endTime: '05:00' })).toEqual({
      endTime: 'It ends before it starts. Check the time.',
    });
  });
});

describe('several days on one ticket', () => {
  it('end on the last of them, or in its night', () => {
    expect(wrong(festival)).toEqual({});
    expect(sent(festival)).toEqual({
      startsAt: '2027-01-02T06:30:00.000Z',
      endsAt: '2027-01-03T16:30:00.000Z',
      endIsGuess: false,
      salesEndAt: '2027-01-03T16:30:00.000Z',
    });
    expect(sent({ ...festival, endTime: '02:00' }).endsAt).toBe('2027-01-03T20:30:00.000Z');
  });

  it('need a last day and an end, which nobody can guess', () => {
    expect(wrong({ ...festival, lastDay: null, endTime: null })).toEqual({
      lastDay: 'Choose the last day.',
      endTime: 'Choose when it ends.',
    });
    for (const lastDay of ['2027-01-01', '2027-01-02']) {
      expect(wrong({ ...festival, lastDay })).toEqual({
        lastDay: 'The last day has to come after the first.',
      });
    }
    expect(wrong({ ...festival, lastDay: '2028-01-01' })).toEqual({});
    expect(wrong({ ...festival, lastDay: '2028-01-02' })).toEqual({
      lastDay: 'An event lasts a year at most.',
    });
  });

  it('forget their last day once it is one date again', () => {
    const one = { ...festival, shape: 'one' as const };
    expect(sent(one)).toEqual({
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
    expect(wrong(saturdays)).toEqual({});
    expect(sent({ ...saturdays, endTime: '11:00', doorsTime: '05:30' })).toEqual({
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
    expect(sent(play)).toMatchObject({
      startsAt: '2027-01-02T09:30:00.000Z',
      endsAt: '2027-01-02T11:30:00.000Z',
      moreDates: [{ startsAt: '2027-01-02T14:00:00.000Z', endsAt: '2027-01-02T16:00:00.000Z' }],
    });
  });

  it('end their sales with the start or the end of each, and not at one moment for all', () => {
    expect(salesEndOf({ ...saturdays, salesEnd: 'set' })).toBe('start');
    expect(sent({ ...saturdays, salesEnd: 'end' })).toMatchObject({
      salesEndAt: '2027-01-02T03:30:00.000Z',
      moreDates: [
        { salesEndAt: '2027-01-09T03:30:00.000Z' },
        { salesEndAt: '2027-01-16T03:30:00.000Z' },
      ],
    });
  });

  it('say what is wrong with the dates, the end and the doors', () => {
    expect(wrong({ ...saturdays, until: null, endTime: '06:00', doorsTime: '07:00' })).toEqual({
      until: 'Choose the last date.',
      endTime: 'It ends before it starts. Check the time.',
      doorsTime: 'Doors have to open before the start.',
    });
  });

  it('are kept while another shape is chosen', () => {
    expect(sent({ ...saturdays, shape: 'one' })).not.toHaveProperty('moreDates');
  });
});

describe('the doors', () => {
  it('open on the evening itself, or before midnight for what starts after it', () => {
    expect(sent({ ...evening, doorsTime: '18:30' }).doorsAt).toBe('2027-01-02T13:00:00.000Z');
    expect(sent({ ...evening, time: '00:30', doorsTime: '23:00' }).doorsAt).toBe(
      '2027-01-01T17:30:00.000Z',
    );
  });

  it('do not open after the start', () => {
    expect(wrong({ ...evening, doorsTime: '19:30' })).toEqual({});
    expect(wrong({ ...evening, doorsTime: '20:00' })).toEqual({
      doorsTime: 'Doors have to open before the start.',
    });
    expect(wrong({ ...evening, doorsTime: '07:30' })).toEqual({});
    expect(wrong({ ...evening, doorsTime: '07:15' })).toEqual({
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
  const wrongSales = (form: TimesForm, opening: number | null = null) =>
    salesEndErrors(form, zone, opening, now);

  it('is the start of one date and the end of several days, until somebody chooses', () => {
    expect(
      [
        evening,
        festival,
        { ...evening, salesEnd: 'end' as const },
        { ...festival, salesEnd: 'start' as const },
      ].map(salesEndOf),
    ).toEqual(['start', 'end', 'end', 'start']);
    expect(sent({ ...evening, salesEnd: 'end' }).salesEndAt).toBe('2027-01-02T17:00:00.000Z');
    expect(sent({ ...festival, salesEnd: 'start' })).not.toHaveProperty('salesEndAt');
    expect(sent(at('2027-01-01', '18:00')).salesEndAt).toBe('2027-01-01T12:30:00.000Z');
  });

  it('lies between the opening and the end of the event', () => {
    expect(wrongSales(evening)).toEqual({});
    expect(wrongSales(at(null, null))).toEqual({
      salesEndDate: 'Choose the day sales end.',
      salesEndTime: 'Choose the time sales end.',
    });
    expect(wrongSales(at('2026-12-23', '15:30'))).toEqual({
      salesEndTime: 'That time has passed. Choose a later one.',
    });
    expect(wrongSales(at('2027-01-02', '22:30'))).toEqual({});
    expect(wrongSales(at('2027-01-02', '22:31'))).toEqual({
      salesEndTime: 'Sales have to end by the time the event ends.',
    });
    expect(wrongSales(at('2027-01-01', '12:00'), Date.parse('2027-01-01T06:30:00Z'))).toEqual({
      salesEndTime: 'Sales have to end after they open.',
    });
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
    expect(saved(sent(form) as Partial<Setup>)).toEqual(form);
  });

  it('from before events had an end is asked for one, with the usual guess', () => {
    expect(saved({})).toEqual(evening);
    expect(endTimeOf(saved({}))).toBe('22:30');
  });
});
