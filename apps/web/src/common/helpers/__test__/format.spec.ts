import { describe, expect, it } from 'vitest';
import {
  formatCountdown,
  formatDayTime,
  formatMoney,
  formatPrice,
  people,
  plural,
} from '@/common/helpers/format';

describe('format', () => {
  it('formats minor units with Indian grouping and drops empty decimals', () => {
    expect(formatMoney(12_500_000, 'INR')).toBe('₹1,25,000');
    expect(formatMoney(149_950, 'INR')).toBe('₹1,499.50');
  });

  it('respects currencies without decimals', () => {
    expect(formatMoney(1500, 'JPY')).toContain('1,500');
  });

  it('calls a zero price free', () => {
    expect(formatPrice(0, 'INR')).toBe('Free');
  });

  it("uses the event's timezone, not the reader's", () => {
    expect(formatDayTime('2027-01-16T20:00:00Z', 'Asia/Kolkata')).toBe('Sun 17 Jan, 1:30 am');
  });

  it('counts down in minutes and seconds and stops at zero', () => {
    expect(formatCountdown(462)).toBe('7:42');
    expect(formatCountdown(9)).toBe('0:09');
    expect(formatCountdown(-3)).toBe('0:00');
  });

  it.each([
    [0, '0:00'],
    [7.9, '0:07'],
    [42, '0:42'],
    [60, '1:00'],
  ])('writes the %s seconds of a video as %s', (seconds, words) => {
    expect(formatCountdown(seconds)).toBe(words);
  });

  it('counts people', () => {
    expect([0, 1, 2, 120_000].map(people)).toEqual([
      '0 people',
      '1 person',
      '2 people',
      '1,20,000 people',
    ]);
  });

  it('pluralises with grouping', () => {
    expect(plural(1, 'ticket')).toBe('1 ticket');
    expect(plural(120_000, 'place')).toBe('1,20,000 places');
  });
});
