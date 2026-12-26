import { describe, expect, it } from 'vitest';
import { dayRangeToIsoPeriod, zoneOf } from '@/common/helpers/wall-clock';

describe('days as moments', () => {
  it('begin and end at midnight where the clocks are, the last day included', () => {
    expect(dayRangeToIsoPeriod({ from: '2027-01-10', to: '2027-01-12' }, 'Asia/Kolkata')).toEqual({
      from: '2027-01-09T18:30:00.000Z',
      to: '2027-01-12T18:30:00.000Z',
    });
  });

  it('are an hour shorter or longer when the clocks change', () => {
    expect(
      dayRangeToIsoPeriod({ from: '2027-03-14', to: '2027-03-14' }, 'America/Los_Angeles'),
    ).toEqual({
      from: '2027-03-14T08:00:00.000Z',
      to: '2027-03-15T07:00:00.000Z',
    });
  });

  it("are the device's for somebody who chose no timezone", () => {
    const preferences = { theme: 'system', hourCycle: 'h12' } as const;
    expect(zoneOf({ ...preferences, timezone: 'Asia/Kolkata' })).toBe('Asia/Kolkata');
    expect(zoneOf({ ...preferences, timezone: null })).toBe('America/Los_Angeles');
  });
});
