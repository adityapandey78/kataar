import { describe, expect, it } from 'vitest';
import { summarizeDays } from '@/modules/discover/domain/days.js';

describe('the days of a page of events', () => {
  it('follow each other as the events do, and say how much of each there is', () => {
    const on = (day: string | null, ofDay: number) => ({ day, ofDay });
    expect(
      summarizeDays([on('2027-01-02', 9), on('2027-01-02', 9), on(null, 1), on('2027-01-03', 1)]),
    ).toEqual([
      { day: '2027-01-02', shown: 2, events: 9 },
      { day: null, shown: 1, events: 1 },
      { day: '2027-01-03', shown: 1, events: 1 },
    ]);
    expect(summarizeDays([])).toEqual([]);
  });
});
