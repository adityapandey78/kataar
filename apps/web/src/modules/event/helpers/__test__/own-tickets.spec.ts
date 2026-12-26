import { describe, expect, it } from 'vitest';
import type { MyTickets } from '@/common/types/services';
import { findTicketsAndHold } from '@/modules/event/helpers/own-tickets';

const store = { name: 'Rang Bhavan', slug: 'rang-bhavan' };
const event = (id: string, startsAt = '2027-02-01T12:00:00.000Z') => ({
  id,
  name: id,
  startsAt,
  endsAt: null,
  endIsGuess: false,
  doorsAt: null,
  category: 'music' as const,
  type: null,
  isPass: false,
  cancelled: false,
  bring: [],
  openingHours: null,
  venue: 'Rang Bhavan',
  city: null,
  address: null,
  coordinates: null,
  timezone: 'Asia/Kolkata',
});
const ticket = (
  id: string,
  of: ReturnType<typeof event>,
  status: 'valid' | 'cancelled' = 'valid',
) => ({
  id,
  bookingId: id,
  status,
  ticketType: 'Gold',
  section: 'Stalls',
  seat: null,
  gate: null,
  event: of,
  moved: null,
  store,
});
const mine: MyTickets = {
  now: '2027-01-10T12:00:00.000Z',
  holds: [
    {
      id: 'hold',
      store,
      event: event('b'),
      tickets: 2,
      totalMinor: 100,
      bookingFeeMinor: 4,
      currency: 'INR',
      heldAt: '2027-01-10T11:58:00.000Z',
      expiresAt: '2027-01-10T12:08:00.000Z',
    },
  ],
  tickets: [
    ticket('1', event('a')),
    ticket('2', event('a'), 'cancelled'),
    ticket('3', event('b')),
    ticket('4', event('gone', '2027-01-09T12:00:00.000Z')),
  ],
  refunds: [],
};

describe('findTicketsAndHold', () => {
  it('finds the tickets and the hold of this event alone, and no cancelled ticket', () => {
    expect(findTicketsAndHold('a', mine)).toMatchObject({ hold: null, tickets: [{ id: '1' }] });
    expect(findTicketsAndHold('b', mine)).toMatchObject({
      hold: { id: 'hold' },
      tickets: [{ id: '3' }],
    });
  });

  it('knows the tickets of an event that is over: its page says how many they had', () => {
    expect(findTicketsAndHold('gone', mine).tickets).toHaveLength(1);
  });
});
