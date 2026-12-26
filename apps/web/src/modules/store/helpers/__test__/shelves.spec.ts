import { describe, expect, it } from 'vitest';
import type { ListedEvent } from '@/common/types/event';
import { arrangeShelves } from '@/modules/store/helpers/shelves';

const event = (id: string, more: Partial<ListedEvent> = {}): ListedEvent => ({
  id,
  name: id,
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

describe('a store page', () => {
  it('leads with the first event that still has tickets', () => {
    const [gone, next, closed] = [
      event('gone', { left: 'none' }),
      event('next', { left: 'few' }),
      event('closed', { status: 'closed' }),
    ];
    expect(arrangeShelves([gone, closed, next])).toEqual({
      lead: next,
      more: [gone],
      closed: [closed],
    });
  });

  it('leads with a sold-out event only when there is nothing else', () => {
    const gone = event('gone', { left: 'none' });
    expect(arrangeShelves([gone])).toEqual({ lead: gone, more: [], closed: [] });
    expect(arrangeShelves([]).lead).toBeUndefined();
  });
});
