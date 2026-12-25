import { describe, expect, it } from 'vitest';
import type { ListedEvent } from '@/common/types/event';
import { invitation, shelvesOf } from '@/modules/store/helpers/shelves';

const event = (id: string, more: Partial<ListedEvent> = {}): ListedEvent => ({
  id,
  name: id,
  poster: null,
  startsAt: '2030-01-15T14:30:00.000Z',
  endsAt: null,
  status: 'on_sale',
  category: 'music', type: null,
  salesOpenAt: null,
  venue: { name: 'Rang Bhavan', city: null, timezone: 'Asia/Kolkata' },
  cheapest: { priceMinor: 60_000, currency: 'INR' },
  left: 'many',
  ...more,
});

describe('a store page', () => {
  it('leads with the first event that still has tickets', () => {
    const [gone, next, closed] = [event('gone', { left: 'none' }), event('next', { left: 'few' }), event('closed', { status: 'closed' })];
    expect(shelvesOf([gone, closed, next])).toEqual({ lead: next, more: [gone], closed: [closed] });
  });

  it('leads with a sold-out event only when there is nothing else, and does not sell it', () => {
    const gone = event('gone', { left: 'none' });
    expect(shelvesOf([gone])).toEqual({ lead: gone, more: [], closed: [] });
    expect(shelvesOf([]).lead).toBeUndefined();
    expect(invitation(gone)).toBe('Sold out, see the event');
    // Not even when its sales are still to open
    expect(invitation({ ...gone, salesOpenAt: '2030-01-10T06:30:00.000Z' })).toBe('Sold out, see the event');
  });

  it('invites with the price, or with when sales open', () => {
    expect(invitation(event('a'))).toBe('Tickets from ₹600');
    expect(invitation(event('a', { cheapest: { priceMinor: 0, currency: 'INR' } }))).toBe('Get free tickets');
    expect(invitation(event('a', { salesOpenAt: '2030-01-10T06:30:00.000Z' }))).toMatch(/^Sales open 10 Jan/);
  });
});
