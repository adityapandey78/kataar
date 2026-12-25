import { describe, expect, it } from 'vitest';
import {
  assertCanMove,
  assertBuyersHearInTime,
  assertNotMovedTooOften,
  timesAfterMove,
  extendPassTimes,
} from '@/modules/catalog/domain/move.js';
import { errorCode } from '@test/unit/domain-error.js';

const at = (day: number, time = '19:30') =>
  new Date(`2030-01-${String(day).padStart(2, '0')}T${time}:00+05:30`);
const now = at(1, '12:00');
const evening = {
  startsAt: at(10),
  endsAt: at(10, '22:30'),
  doorsAt: at(10, '18:30'),
  salesOpenAt: null,
  salesEndAt: null,
};

describe('timesAfterMove', () => {
  it('takes the end and the doors along, by as much as the start', () => {
    expect(timesAfterMove(evening, { startsAt: at(17, '20:00') }, now)).toEqual({
      startsAt: at(17, '20:00'),
      endsAt: at(17, '23:00'),
      doorsAt: at(17, '19:00'),
      salesOpenAt: null,
      salesEndAt: null,
    });
    expect(
      timesAfterMove({ ...evening, endsAt: null, doorsAt: null }, { startsAt: at(17) }, now),
    ).toMatchObject({ endsAt: null, doorsAt: null });
  });

  it('believes an end and doors that are said', () => {
    expect(
      timesAfterMove(
        evening,
        { startsAt: at(17), endsAt: at(17, '21:00'), doorsAt: at(17, '19:00') },
        now,
      ),
    ).toMatchObject({ endsAt: at(17, '21:00'), doorsAt: at(17, '19:00') });
  });

  it('says no doors any more when they are taken back', () => {
    expect(timesAfterMove(evening, { startsAt: at(17), doorsAt: null }, now).doorsAt).toBeNull();
  });

  it('ends sales as long before the start as they ended before, or with the event if they did', () => {
    expect(
      timesAfterMove({ ...evening, salesEndAt: at(8) }, { startsAt: at(17) }, now).salesEndAt,
    ).toEqual(at(15));
    expect(
      timesAfterMove(
        { ...evening, salesEndAt: evening.endsAt },
        { startsAt: at(17), endsAt: at(17, '23:30') },
        now,
      ).salesEndAt,
    ).toEqual(at(17, '23:30'));
  });

  it('never lets sales go on after a shorter evening', () => {
    expect(
      timesAfterMove(
        { ...evening, salesEndAt: at(10, '22:00') },
        { startsAt: at(17), endsAt: at(17, '20:30') },
        now,
      ).salesEndAt,
    ).toEqual(at(17, '20:30'));
  });

  it('ends sales now when the moment for it has passed by the new date', () => {
    expect(
      timesAfterMove({ ...evening, salesEndAt: at(7) }, { startsAt: at(3) }, now).salesEndAt,
    ).toEqual(now);
  });

  it('leaves the opening of sales where it is', () => {
    expect(
      timesAfterMove({ ...evening, salesOpenAt: at(2) }, { startsAt: at(17) }, now).salesOpenAt,
    ).toEqual(at(2));
  });
});

describe('assertCanMove', () => {
  const event = {
    ...evening,
    status: 'on_sale' as const,
    cancelledAt: null,
    stoppedBecause: null,
    isPass: false,
  };
  const refusal = (change: Partial<typeof event> | object, when = now) =>
    errorCode(() => assertCanMove({ ...event, ...change }, when));

  it('lets what is published and has not begun move, also with its sales closed', () => {
    expect(() => assertCanMove(event, now)).not.toThrow();
    expect(() => assertCanMove({ ...event, status: 'closed' }, now)).not.toThrow();
  });

  it('refuses a draft, what is called off or stopped, a pass, and what has begun', () => {
    expect(refusal({ status: 'draft' })).toBe('event.not_published');
    expect(refusal({ status: 'closed', cancelledAt: now })).toBe('event.cancelled');
    expect(refusal({ status: 'closed', stoppedBecause: 'Checking' })).toBe('event.stopped');
    expect(refusal({ isPass: true })).toBe('series.pass_cannot_move');
    expect(refusal({}, event.startsAt)).toBe('event.has_started');
  });
});

describe('assertInTime', () => {
  const refusal = (after: Date) =>
    errorCode(() => assertBuyersHearInTime(evening.startsAt, after, now));

  it('wants a day for whoever has to come earlier', () => {
    expect(refusal(new Date(now.getTime() + 24 * 3_600_000 - 1))).toBe('event.moved_too_soon');
    expect(refusal(new Date(now.getTime() + 24 * 3_600_000))).toBe('no-error');
  });

  it('lets an evening with rain begin two hours later', () => {
    expect(errorCode(() => assertBuyersHearInTime(at(1, '13:00'), at(1, '15:00'), now))).toBe(
      'no-error',
    );
  });
});

describe('assertNotMovedTooOften', () => {
  const hoursAgo = (...hours: number[]) =>
    hours.map((ago) => ({ movedAt: new Date(now.getTime() - ago * 3_600_000) }));
  const refusal = (...hours: number[]) =>
    errorCode(() => assertNotMovedTooOften(hoursAgo(...hours), now));

  it('counts three in the last 24 hours, the last first', () => {
    expect(refusal()).toBe('no-error');
    expect(refusal(1, 2)).toBe('no-error');
    expect(refusal(1, 2, 23.9)).toBe('event.moved_too_often');
    expect(refusal(1, 2, 24)).toBe('no-error');
  });
});

describe('a pass whose date has moved', () => {
  const pass = {
    startsAt: at(10),
    endsAt: at(24, '22:30'),
    doorsAt: at(10, '18:30'),
    salesOpenAt: at(5),
    salesEndAt: null,
  };
  const date = (day: number) => ({ ...evening, startsAt: at(day), endsAt: at(day, '22:30') });

  it('reaches to it, and never gets shorter', () => {
    expect(extendPassTimes(pass, date(28))).toEqual({ ...pass, endsAt: at(28, '22:30') });
    expect(extendPassTimes(pass, date(17))).toEqual(pass);
    expect(extendPassTimes(pass, date(8))).toEqual({
      ...pass,
      startsAt: at(8),
      doorsAt: at(8, '18:30'),
    });
  });

  it('is over with its last date when nobody has said when it ends', () => {
    const open = { ...pass, endsAt: null };
    expect(extendPassTimes(open, { ...date(17), endsAt: null }).endsAt).toEqual(at(17));
    // It was to be over when it began, and now it begins before that
    expect(extendPassTimes(open, { ...date(8), endsAt: null })).toMatchObject({
      startsAt: at(8),
      endsAt: at(10),
    });
    expect(extendPassTimes(open, { ...date(10), endsAt: null })).toEqual(open);
  });

  it('is sold until its end if it was, and otherwise until the moment that was said', () => {
    expect(extendPassTimes({ ...pass, salesEndAt: pass.endsAt }, date(28)).salesEndAt).toEqual(
      at(28, '22:30'),
    );
    expect(extendPassTimes({ ...pass, salesEndAt: at(12) }, date(28)).salesEndAt).toEqual(at(12));
  });

  it('cannot begin before its sales open, nor last longer than a year', () => {
    expect(errorCode(() => extendPassTimes(pass, date(5)))).toBe('series.pass_cannot_follow');
    expect(
      errorCode(() =>
        extendPassTimes(pass, {
          ...evening,
          startsAt: new Date('2031-02-01T14:00:00.000Z'),
          endsAt: null,
        }),
      ),
    ).toBe('series.pass_cannot_follow');
  });
});
