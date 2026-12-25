import { describe, expect, it } from 'vitest';
import { invitation, leadOf } from '@/common/helpers/invitation';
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
    expect(invitation(event())).toBe('Tickets from ₹600');
    expect(invitation(event({ cheapest: { priceMinor: 0, currency: 'INR' } }))).toBe(
      'Get free tickets',
    );
    expect(invitation(event({ salesOpenAt: '2030-01-10T06:30:00.000Z' }))).toMatch(
      /^Sales open 10 Jan/,
    );
    expect(invitation(event({ nextTicketsAt: '2030-01-10T06:30:00.000Z' }))).toBe(
      'Next tickets Thu 10 Jan, 12 noon',
    );
  });

  it('does not sell what is sold out, not even when its sales are still to open', () => {
    expect(invitation(event({ left: 'none' }))).toBe('Sold out, see the event');
    expect(invitation(event({ left: 'none', salesOpenAt: '2030-01-10T06:30:00.000Z' }))).toBe(
      'Sold out, see the event',
    );
  });
});

describe('the event that a page is about', () => {
  it('is the first that has places, and a sold-out one only when there is no other', () => {
    const [gone, next] = [event({ id: 'gone', left: 'none' }), event({ id: 'next' })];
    expect(leadOf([gone, next])).toBe(next);
    expect(leadOf([gone])).toBe(gone);
    expect(leadOf([])).toBeUndefined();
  });
});
