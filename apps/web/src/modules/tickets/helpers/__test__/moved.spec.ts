import { describe, expect, it } from 'vitest';
import { movedOrders } from '@/modules/tickets/helpers/moved';
import type { Ticket } from '@/modules/tickets/types/tickets';

const now = Date.parse('2027-01-10T12:00:00.000Z');
const moved = {
  from: '2027-02-01T14:30:00.000Z',
  returnBy: '2027-01-12T12:00:00.000Z',
  paidMinor: 200_000,
  currency: 'INR',
};
const ticket = (id: string, bookingId: string, more: Partial<Ticket> = {}): Ticket => ({
  id,
  bookingId,
  status: 'valid',
  ticketType: 'Gold',
  section: 'Stalls',
  seat: null,
  gate: null,
  event: {
    id: 'e',
    name: 'Monsoon',
    startsAt: '2027-02-08T14:30:00.000Z',
    endsAt: null,
    endIsGuess: false,
    isPass: false,
    doorsAt: null,
    category: 'music',
    type: null,
    bring: [],
    openingHours: null,
    venue: 'Rang Bhavan',
    city: null,
    address: null,
    coordinates: null,
    timezone: 'Asia/Kolkata',
    cancelled: false,
  },
  moved,
  ...more,
});

describe('orders of an event that was moved', () => {
  it('are one each, with their tickets and what comes back', () => {
    expect(
      movedOrders(
        [
          ticket('1', 'a'),
          ticket('2', 'a'),
          ticket('3', 'b', { moved: { ...moved, paidMinor: 100_000 } }),
        ],
        now,
      ),
    ).toEqual([
      { bookingId: 'a', tickets: 2, ...moved, canReturn: true },
      { bookingId: 'b', tickets: 1, ...moved, paidMinor: 100_000, canReturn: true },
    ]);
  });

  it('can no longer be given back once the time for it is over', () => {
    expect(movedOrders([ticket('1', 'a')], Date.parse(moved.returnBy))).toMatchObject([
      { bookingId: 'a', canReturn: false },
    ]);
  });

  it('cannot be given back here when the organizer has the money', () => {
    expect(
      movedOrders([ticket('1', 'a', { moved: { ...moved, returnBy: null } })], now),
    ).toMatchObject([{ bookingId: 'a', returnBy: null, canReturn: false }]);
  });

  it('are none that were bought for the new date, or are cancelled', () => {
    const off = ticket('3', 'c');
    expect(
      movedOrders(
        [
          ticket('1', 'a', { moved: null }),
          ticket('2', 'b', { status: 'cancelled' }),
          { ...off, event: { ...off.event, cancelled: true } },
        ],
        now,
      ),
    ).toEqual([]);
  });
});
