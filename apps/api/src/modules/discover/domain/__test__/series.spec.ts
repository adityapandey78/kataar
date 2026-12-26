import { describe, expect, it } from 'vitest';
import { pickOnePerSeries, summarizeOtherDates } from '@/modules/discover/domain/series.js';
import type { ComingDate } from '@/modules/discover/types/domain.js';

const date = (id: string, day: string, hour = 6, more: Partial<ComingDate> = {}): ComingDate => ({
  id,
  seriesId: 'trek',
  day,
  startsAt: new Date(`${day}T${String(hour).padStart(2, '0')}:00:00Z`),
  hasPlaces: true,
  ...more,
});
const soldOut = { hasPlaces: false };

describe('what a card says about the other dates of a series', () => {
  it('counts days, and not the times on them', () => {
    const shown = date('a', '2027-01-02');
    expect(
      summarizeOtherDates(shown, [
        shown,
        date('b', '2027-01-02', 16),
        date('c', '2027-01-09'),
        date('d', '2027-01-09', 16),
        date('e', '2027-01-16'),
      ]),
    ).toEqual({ dates: 2, times: 0 });
  });

  it('counts times when all that is left is on one day', () => {
    const shown = date('a', '2027-01-02', 11);
    expect(
      summarizeOtherDates(shown, [
        shown,
        date('b', '2027-01-02', 14),
        date('c', '2027-01-02', 17),
        date('d', '2027-01-09', 11, soldOut),
      ]),
    ).toEqual({ dates: 0, times: 2 });
  });

  it('leaves out what is sold out, unless everything is', () => {
    const shown = date('a', '2027-01-02');
    const others = [date('b', '2027-01-09', 6, soldOut), date('c', '2027-01-16')];
    expect(summarizeOtherDates(shown, [shown, ...others])).toEqual({ dates: 1, times: 0 });
    expect(
      summarizeOtherDates(
        shown,
        [shown, ...others].map((one) => ({ ...one, ...soldOut })),
      ),
    ).toEqual({ dates: 2, times: 0 });
  });

  it('says nothing about the last one', () => {
    const shown = date('a', '2027-01-02');
    expect(summarizeOtherDates(shown, [shown])).toEqual({ dates: 0, times: 0 });
  });
});

describe('a list in which a series is one', () => {
  const ids = (events: ComingDate[]) => pickOnePerSeries(events).map(({ id }) => id);

  it('shows its first date with places, and what stands alone', () => {
    expect(
      ids([
        date('a', '2027-01-02', 6, soldOut),
        date('alone', '2027-01-03', 6, { seriesId: null }),
        date('b', '2027-01-09'),
        date('c', '2027-01-16'),
        date('another', '2027-01-17', 6, { seriesId: null }),
      ]),
    ).toEqual(['alone', 'b', 'another']);
  });

  it('shows the first one of a series that is sold out', () => {
    expect(ids([date('a', '2027-01-02', 6, soldOut), date('b', '2027-01-09', 6, soldOut)])).toEqual(
      ['a'],
    );
  });
});
