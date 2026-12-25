import { describe, expect, it } from 'vitest';
import { periodOf } from '@/modules/sales/domain/period.js';

describe('periodOf', () => {
  it('runs from midnight to midnight in India', () => {
    expect(periodOf({ from: '2027-01-10', to: '2027-01-10' })).toEqual({
      start: new Date('2027-01-09T18:30:00Z'),
      end: new Date('2027-01-10T18:30:00Z'),
    });
  });

  it('takes a whole leap year', () => {
    expect(() => periodOf({ from: '2028-01-01', to: '2028-12-31' })).not.toThrow();
  });

  it.each([
    ['2027-02-31', '2027-03-05', /not a date/],
    ['2027-13-01', '2027-13-05', /not a date/],
    ['2027-01-11', '2027-01-10', /after the last/],
    ['2027-01-01', '2028-01-02', /at most 366/],
  ])('refuses %s to %s', (from, to, message) => {
    expect(() => periodOf({ from, to })).toThrow(message);
  });
});
