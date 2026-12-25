import { describe, expect, it } from 'vitest';
import { daysOf, endOf, salesEndOf } from '../event-times.ts';

const startsAt = '2027-01-15T14:30:00Z';

describe('the times of an event', () => {
  it('ends at its end, and at its start while nobody said', () => {
    expect(endOf({ startsAt, endsAt: '2027-01-17T17:30:00Z' })).toBe('2027-01-17T17:30:00Z');
    expect(endOf({ startsAt, endsAt: null })).toBe(startsAt);
  });

  it('sells online until its start, unless it says otherwise', () => {
    expect(salesEndOf({ startsAt, salesEndAt: null })).toBe(startsAt);
    expect(salesEndOf({ startsAt, salesEndAt: '2027-01-15T12:30:00Z' })).toBe(
      '2027-01-15T12:30:00Z',
    );
    // A room reported by an API from before there was an end of sales
    expect(salesEndOf({ startsAt })).toBe(startsAt);
  });
});

describe('the days of an event', () => {
  // Friday 15 January, 8 in the evening in India
  it.each([
    ['nobody said when it ends', null, '2027-01-15'],
    ['it ends the same evening', '2027-01-15T17:30:00Z', '2027-01-15'],
    ['it ends at midnight', '2027-01-15T18:30:00Z', '2027-01-15'],
    ['it goes on until just before six', '2027-01-16T00:29:59Z', '2027-01-15'],
    ['it goes on until six', '2027-01-16T00:30:00Z', '2027-01-16'],
    ['it ends on Sunday', '2027-01-17T12:00:00Z', '2027-01-17'],
    ['its last night ends on Monday at 1 am', '2027-01-17T19:30:00Z', '2027-01-17'],
  ])('when %s', (_case, endsAt, last) => {
    expect(daysOf({ startsAt, endsAt }, 'Asia/Kolkata')).toEqual({ first: '2027-01-15', last });
  });

  it.each([
    ['an hour longer', '2026-10-24T21:00:00Z', '2026-10-25T05:30:00Z', '2026-10-24'],
    ['an hour shorter', '2027-03-27T22:00:00Z', '2027-03-28T04:30:00Z', '2027-03-27'],
  ])(
    'are one for a party until half past five in a night that is %s',
    (_case, startsAt, endsAt, day) => {
      expect(daysOf({ startsAt, endsAt }, 'Europe/London')).toEqual({ first: day, last: day });
    },
  );

  it('are one for a walk before six in the morning', () => {
    expect(
      daysOf(
        { startsAt: new Date('2027-01-15T23:00:00Z'), endsAt: new Date('2027-01-16T00:15:00Z') },
        'Asia/Kolkata',
      ),
    ).toEqual({ first: '2027-01-16', last: '2027-01-16' });
  });
});
