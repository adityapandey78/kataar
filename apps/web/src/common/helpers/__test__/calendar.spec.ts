import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  clampDay,
  dayInWords,
  rangeInWords,
  todayIn,
  weekday,
} from '@/common/helpers/calendar';

describe('the calendar', () => {
  it('starts weeks on Monday', () => {
    expect(weekday('2027-01-11')).toBe(0);
    expect(weekday('2027-01-10')).toBe(6);
  });

  it('counts over the ends of months and years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2027-01-15', -1)).toBe('2026-12-15');
    expect(addMonths('2028-02-29', 12)).toBe('2029-02-28');
  });

  it('keeps to its limits, which are allowed themselves', () => {
    const limits = { min: '2027-01-10', max: '2027-02-10' };
    expect(clampDay('2026-12-10', limits)).toBe('2027-01-10');
    expect(clampDay('2027-03-01', limits)).toBe('2027-02-10');
  });

  it('knows today in India, not on the device', () => {
    expect(todayIn(undefined, Date.parse('2026-12-23T19:00:00Z'))).toBe('2026-12-24');
  });

  it('says days in full', () => {
    expect(dayInWords('2027-01-10')).toBe('Sun 10 January 2027');
    expect(rangeInWords({ from: '2027-01-10', to: '2027-02-02' })).toBe('10 Jan to 2 Feb');
    expect(rangeInWords({ from: '2027-01-10', to: '2027-01-10' })).toBe('10 Jan');
  });
});
