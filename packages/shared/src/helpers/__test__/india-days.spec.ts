import { describe, expect, it } from 'vitest';
import { indiaDay, startOfIndiaDay, weekendOf } from '../india-days.ts';

describe('days in India', () => {
  it('begin at half past six in the evening of London', () => {
    expect(indiaDay('2027-01-15T18:29:59Z')).toBe('2027-01-15');
    expect(indiaDay(new Date('2027-01-15T18:30:00Z'))).toBe('2027-01-16');
    expect(startOfIndiaDay('2027-01-16')).toEqual(new Date('2027-01-15T18:30:00Z'));
    expect(startOfIndiaDay('2026-12-31', 2)).toEqual(new Date('2027-01-01T18:30:00Z'));
  });

  it.each([
    ['Monday', '2026-12-28', ['2027-01-02', '2027-01-03']],
    ['Friday', '2027-01-01', ['2027-01-02', '2027-01-03']],
    ['Saturday', '2027-01-02', ['2027-01-02', '2027-01-03']],
    ['Sunday', '2027-01-03', ['2027-01-03']],
  ])('on a %s this weekend is what is still to come of it', (_, today, days) => {
    expect(weekendOf(today)).toEqual(days);
  });
});
