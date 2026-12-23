import { describe, expect, it } from 'vitest';
import { addDays, addMonths, clampDay, dayAfterKey, dayInWords, isWithin, rangeInWords, todayIn, weeksOf } from '@/common/helpers/calendar';

describe('the calendar', () => {
  it('starts weeks on Monday and leaves out the days of other months', () => {
    const weeks = weeksOf('2027-01-10'); // 1 January 2027 is a Friday
    expect(weeks[0]).toEqual([null, null, null, null, '2027-01-01', '2027-01-02', '2027-01-03']);
    expect(weeks.at(-1)![6]).toBe('2027-01-31');
    expect(weeksOf('2027-02-14')).toHaveLength(4);
  });

  it('counts over the ends of months and years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2027-01-15', -1)).toBe('2026-12-15');
    expect(addMonths('2028-02-29', 12)).toBe('2029-02-28');
  });

  it('moves by day, week, month and year', () => {
    const from = '2027-01-13'; // a Wednesday
    expect(dayAfterKey('ArrowDown', false, from)).toBe('2027-01-20');
    expect(dayAfterKey('ArrowUp', false, from)).toBe('2027-01-06');
    expect(dayAfterKey('ArrowRight', false, '2027-01-31')).toBe('2027-02-01');
    expect(dayAfterKey('ArrowLeft', false, '2027-02-01')).toBe('2027-01-31');
    expect(dayAfterKey('Home', false, from)).toBe('2027-01-11');
    expect(dayAfterKey('End', false, from)).toBe('2027-01-17');
    expect(dayAfterKey('PageUp', false, from)).toBe('2026-12-13');
    expect(dayAfterKey('PageDown', true, from)).toBe('2028-01-13');
    expect(dayAfterKey('Enter', false, from)).toBeNull();
  });

  it('keeps to its limits, which are allowed themselves', () => {
    const limits = { min: '2027-01-10', max: '2027-02-10' };
    expect(isWithin('2027-01-10', limits)).toBe(true);
    expect(isWithin('2027-02-11', limits)).toBe(false);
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
