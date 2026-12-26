import { describe, expect, it } from 'vitest';
import { eventButtonText, featuredEvent } from '@/common/helpers/featured-event';
import type { ListedEvent } from '@/common/types/event';

const event = (more: Partial<ListedEvent> = {}): ListedEvent => ({
  id: 'a',
  name: 'a',
  poster: null,
  startsAt: '2030-01-15T14:30:00.000Z',
  endsAt: null,
  status: 'on_sale',
  category: 'music',
  type: null,
  level: null,
  minAge: null,
  salesOpenAt: null,
  nextTicketsAt: null,
  venue: { name: 'Rang Bhavan', city: null, timezone: 'Asia/Kolkata' },
  cheapest: { priceMinor: 60_000, currency: 'INR' },
  left: 'many',
  series: null,
  ...more,
});

describe('the button of the event that a page is about', () => {
  it('invites with the price, or with when sales open', () => {
    expect(eventButtonText(event())).toBe('Tickets from ₹600');
    expect(eventButtonText(event({ cheapest: { priceMinor: 0, currency: 'INR' } }))).toBe(
      'Get free tickets',
    );
    expect(eventButtonText(event({ salesOpenAt: '2030-01-10T06:30:00.000Z' }))).toMatch(
      /^Sales open 10 Jan/,
    );
    expect(eventButtonText(event({ nextTicketsAt: '2030-01-10T06:30:00.000Z' }))).toBe(
      'Next tickets Thu 10 Jan, 12 noon',
    );
  });

  it('does not sell what is sold out, not even when its sales are still to open', () => {
    expect(eventButtonText(event({ left: 'none' }))).toBe('Sold out, see the event');
    expect(eventButtonText(event({ left: 'none', salesOpenAt: '2030-01-10T06:30:00.000Z' }))).toBe(
      'Sold out, see the event',
    );
  });
});

describe('the event that a page is about', () => {
  it('is the first that has places, and a sold-out one only when there is no other', () => {
    const [gone, next] = [event({ id: 'gone', left: 'none' }), event({ id: 'next' })];
    expect(featuredEvent([gone, next])).toBe(next);
    expect(featuredEvent([gone])).toBe(gone);
    expect(featuredEvent([])).toBeUndefined();
  });
});
