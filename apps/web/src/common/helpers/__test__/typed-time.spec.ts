import { describe, expect, it } from 'vitest';
import { timeInWords, timeOptions, parseTimes } from '@/common/helpers/typed-time';

describe('times of day', () => {
  it('are said the way the person reads clocks', () => {
    expect(timeInWords('19:30', 'h12')).toBe('7:30 pm');
    expect(timeInWords('00:05', 'h12')).toBe('12:05 am');
    expect(timeInWords('12:00', 'h12')).toBe('12:00 pm');
    expect(timeInWords('19:30', 'h23')).toBe('19:30');
  });

  it.each([
    ['7:42 pm', ['19:42']],
    ['7.42PM', ['19:42']],
    ['1942', ['19:42']],
    ['19:42', ['19:42']],
    ['7', ['19:00', '07:00']],
    ['12', ['12:00', '00:00']],
    ['12 am', ['00:00']],
    ['07:15', ['07:15']],
    ['7:75', []],
    ['25:00', []],
    ['13 pm', []],
    ['noon', []],
  ])('understand %s', (typed, meant) => {
    expect(parseTimes(typed)).toEqual(meant);
  });

  it('come in quarters of an hour until something is typed', () => {
    const options = timeOptions('', 'h12');
    expect(options).toHaveLength(96);
    expect(options[77]).toEqual({ value: '19:15', label: '7:15 pm' });
    expect(timeOptions('7:42', 'h23').map(({ label }) => label)).toEqual(['19:42', '07:42']);
  });
});
