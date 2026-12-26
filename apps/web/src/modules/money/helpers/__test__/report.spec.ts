import { describe, expect, it } from 'vitest';
import { findBestStroke, toStrokes } from '@/modules/money/helpers/daily-sales';
import { getPeriodDays, parseReportFilters, reportPath } from '@/modules/money/helpers/period';

const day = (
  date: string,
  tickets: number,
  salesMinor = 0,
  refundedMinor = 0,
  currency = 'INR',
) => ({ day: date, tickets, salesMinor, refundedMinor, currency });
const read = (address: string) => parseReportFilters(new URLSearchParams(address));

describe('the period of a report', () => {
  it.each([
    ['last-7', '2027-03-04', '2027-03-10'],
    ['last-30', '2027-02-09', '2027-03-10'],
    ['this-month', '2027-03-01', '2027-03-10'],
    ['last-month', '2027-02-01', '2027-02-28'],
  ] as const)('%s runs from %s to %s', (period, from, to) => {
    expect(getPeriodDays(period, '2027-03-10')).toEqual({ from, to });
  });

  it('keeps itself in the address, and says nothing there about the usual one', () => {
    for (const address of ['', 'period=last-7', 'from=2027-01-01&to=2027-01-31&eventId=e1']) {
      expect(reportPath(read(address))).toBe(`/dashboard/money/report${address && `?${address}`}`);
    }
  });

  it('does not follow a mistyped address', () => {
    expect(read('period=ever&from=2027-02-31&to=2027-03-01')).toEqual({
      period: 'last-30',
      eventId: null,
    });
  });
});

describe('strokes', () => {
  it('has one for every day, with what happened on it', () => {
    const strokes = toStrokes(
      [day('2027-01-10', 42, 3_780_000, 180_000), day('2027-01-10', 1, 0, 0, 'USD')],
      { from: '2027-01-09', to: '2027-01-11' },
    );
    expect(strokes.map(({ sentence }) => sentence)).toEqual([
      'Sat 9 Jan: 0 tickets',
      'Sun 10 Jan: 43 tickets, ₹37,800 sold, ₹1,800 refunded',
      'Mon 11 Jan: 0 tickets',
    ]);
    expect(findBestStroke(strokes)).toBe(1);
  });

  it('goes by week above 92 days, from Monday', () => {
    const range = { from: '2027-01-01', to: '2027-04-02' };
    expect(toStrokes([], range)).toHaveLength(92);
    const strokes = toStrokes([day('2027-01-05', 2), day('2027-01-10', 3)], {
      ...range,
      to: '2027-04-03',
    });
    expect(strokes).toHaveLength(14);
    expect(strokes[1]!.sentence).toBe('Week from Mon 4 Jan: 5 tickets');
  });
});
