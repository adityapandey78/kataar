import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFERENCES } from '@kataar/shared';
import { formatClock, formatWhen } from '@/common/helpers/when';

const evening = '2026-12-23T18:35:00.000Z';

describe('formatWhen', () => {
  it("uses the person's own timezone and clock", () => {
    expect(formatWhen(evening, { ...DEFAULT_PREFERENCES, timezone: 'Asia/Kolkata' })).toBe(
      '24 Dec 2026, 12:05 am',
    );
    expect(
      formatWhen(evening, { ...DEFAULT_PREFERENCES, timezone: 'Asia/Kolkata', hourCycle: 'h23' }),
    ).toBe('24 Dec 2026, 00:05');
    expect(
      formatWhen(evening, { ...DEFAULT_PREFERENCES, timezone: 'Europe/London', hourCycle: 'h23' }),
    ).toBe('23 Dec 2026, 18:35');
  });
});

describe('formatClock', () => {
  it('is the same time without its day', () => {
    const preferences = { ...DEFAULT_PREFERENCES, timezone: 'Asia/Kolkata' };
    expect(formatClock(evening, preferences)).toBe('12:05 am');
    expect(formatClock(evening, { ...preferences, hourCycle: 'h23' })).toBe('00:05');
  });
});
