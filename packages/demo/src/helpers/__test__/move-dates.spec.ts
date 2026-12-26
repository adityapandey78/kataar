import { describe, expect, it } from 'vitest';
import { moveDates } from '../move-dates.ts';

/** A Saturday evening in India. */
const RECORDED = new Date('2026-12-26T12:00:00.000Z');

describe('the dates of a recording', () => {
  it('stay on their weekday and at their hour, however late somebody looks', () => {
    const event = { startsAt: '2027-01-02T14:30:00.000Z', dates: ['2027-01-02', '2027-01-03'] };
    expect(moveDates(event, RECORDED, new Date('2026-12-30T09:00:00Z'))).toEqual(event);
    expect(moveDates(event, RECORDED, new Date('2027-01-10T09:00:00Z'))).toEqual({
      startsAt: '2027-01-16T14:30:00.000Z',
      dates: ['2027-01-16', '2027-01-17'],
    });
  });

  it('are as long ago as they were, when they are about what happened', () => {
    const order = {
      createdAt: '2026-12-26T11:55:00.000Z',
      event: { startsAt: '2026-12-05T14:30:00.000Z' },
    };
    expect(moveDates(order, RECORDED, new Date('2027-01-05T03:20:00.000Z'))).toEqual({
      createdAt: '2027-01-05T03:15:00.000Z',
      event: { startsAt: '2026-12-12T14:30:00.000Z' },
    });
  });

  it('call the day of the recording today', () => {
    const days = [{ day: '2026-12-25' }, { day: '2026-12-26' }];
    expect(moveDates(days, RECORDED, new Date('2027-01-05T03:20:00.000Z'))).toEqual([
      { day: '2027-01-04' },
      { day: '2027-01-05' },
    ]);
  });

  it('leave words and numbers alone', () => {
    const text = { name: 'New Year 2026-12-31 party', priceMinor: 20_261_226, bring: ['2 litres'] };
    expect(moveDates(text, RECORDED, new Date('2028-01-01T00:00:00Z'))).toEqual(text);
  });
});
