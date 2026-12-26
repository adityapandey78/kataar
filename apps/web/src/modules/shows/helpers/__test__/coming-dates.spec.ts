import { describe, expect, it } from 'vitest';
import type { Sales, Show } from '@/common/types/services';
import { countComingDrafts, findComingDates } from '@/modules/shows/helpers/coming-dates';
import { createCardFromSales } from '@/modules/shows/helpers/listing-card';
import { putOnSaleQuestion } from '@/modules/shows/helpers/put-on-sale-text';

const date = (id: string, startsAt: string, more: Partial<Show> = {}) =>
  ({ id, startsAt, status: 'on_sale', isPass: false, ...more }) as Show;
const over = date('over', '2026-12-19T00:30:00Z');
const next = date('next', '2027-01-02T00:30:00Z');
const draft = date('draft', '2027-01-09T00:30:00Z', { status: 'draft' });
const other = date('other', '2027-01-16T00:30:00Z', { status: 'draft' });
const pass = date('pass', '2027-01-02T00:30:00Z', { isPass: true });
const dates = { now: '2026-12-25T10:00:00Z', shows: [over, next, draft, other, pass] };

describe('a change to one date', () => {
  it('can be meant for those to come, and not for a pass', () => {
    expect(findComingDates(next, dates).map(({ id }) => id)).toEqual(['next', 'draft', 'other']);
    expect(findComingDates(pass, dates)).toEqual([]);
  });

  it('puts all drafts among them on sale together, and a pass by itself', () => {
    expect(countComingDrafts(draft, dates)).toBe(2);
    expect(countComingDrafts({ ...pass, status: 'draft' } as Show, dates)).toBe(1);
  });
});

describe('the card in the preview', () => {
  const place = { city: 'Lonavala' };
  const salesOf = (seriesId: string | null, prices: number[]) =>
    ({
      now: dates.now,
      show: { ...next, seriesId, venue: { name: 'Village', timezone: 'Asia/Kolkata' } },
      sections: prices.map((priceMinor) => ({ priceMinor, currency: 'INR' })),
      place,
    }) as unknown as Sales;
  const cardOf = (coming: string[], seriesId: string | null = 'over') =>
    createCardFromSales(
      salesOf(seriesId, [100]),
      coming.map((startsAt) => ({ startsAt })),
    ).series;

  it('names the cheapest price as buyers see it, booking fee included', () => {
    expect(createCardFromSales(salesOf(null, [250_000, 50_000]), []).cheapest).toEqual({
      priceMinor: 51_770,
      currency: 'INR',
    });
    expect(createCardFromSales(salesOf(null, [0]), []).cheapest).toEqual({
      priceMinor: 0,
      currency: 'INR',
    });
  });

  it('says how many more days there are, or how many more times on the only day', () => {
    expect(
      cardOf(['2027-01-02T00:30:00Z', '2027-01-09T00:30:00Z', '2027-01-09T10:30:00Z']),
    ).toEqual({ id: 'over', dates: 1, times: 0 });
    expect(cardOf(['2027-01-02T00:30:00Z', '2027-01-02T10:30:00Z'])).toEqual({
      id: 'over',
      dates: 0,
      times: 1,
    });
    expect(cardOf(['2027-01-02T00:30:00Z'])).toBeNull();
    expect(cardOf([], null)).toBeNull();
  });
});

describe('the question before dates go on sale', () => {
  it('says how many, and that buyers can choose any of them', () => {
    expect(putOnSaleQuestion('Fort Trek', null, 'shown', 12)).toMatchObject({
      title: 'Put 12 dates on sale?',
      confirmLabel: 'Put 12 dates on sale',
    });
    expect(putOnSaleQuestion('Fort Trek', '2 Jan, 10:00 am', 'shown', 12).body).toContain(
      'Buyers can choose any of them at once, and buy from 2 Jan, 10:00 am. Venue and prices can no longer be changed, and everybody with a ticket hears of a new date.',
    );
    expect(putOnSaleQuestion('Fort Trek', null, 'shown')).toMatchObject({
      title: 'Put Fort Trek on sale?',
      confirmLabel: 'Put on sale',
    });
  });
});
