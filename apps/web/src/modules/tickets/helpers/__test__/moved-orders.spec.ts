import { describe, expect, it } from 'vitest';
import {
  findMovedOrders,
  movedText,
  returnConsequences,
} from '@/modules/tickets/helpers/moved-orders';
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
      findMovedOrders(
        [
          ticket('1', 'a'),
          ticket('2', 'a'),
          ticket('3', 'b', { moved: { ...moved, paidMinor: 100_000 } }),
        ],
        now,
      ),
    ).toEqual([
      { bookingId: 'a', ticketCount: 2, ...moved, canReturn: true },
      { bookingId: 'b', ticketCount: 1, ...moved, paidMinor: 100_000, canReturn: true },
    ]);
  });

  it('can no longer be given back once the time for it is over', () => {
    expect(findMovedOrders([ticket('1', 'a')], Date.parse(moved.returnBy))).toMatchObject([
      { bookingId: 'a', canReturn: false },
    ]);
  });

  it('cannot be given back here when the organizer has the money', () => {
    expect(
      findMovedOrders([ticket('1', 'a', { moved: { ...moved, returnBy: null } })], now),
    ).toMatchObject([{ bookingId: 'a', returnBy: null, canReturn: false }]);
  });

  it('are none that were bought for the new date, or are cancelled', () => {
    const off = ticket('3', 'c');
    expect(
      findMovedOrders(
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

describe('what is said about a moved event', () => {
  const { event } = ticket('1', 'a');
  const textFor = (part: Partial<typeof moved> | { returnBy: null }) =>
    movedText(event, findMovedOrders([ticket('1', 'a', { moved: { ...moved, ...part } })], now));

  it('promises money back only to whoever paid through Kataar', () => {
    expect(textFor({})).toBe(
      'It was on Mon 1 Feb, 8:00 pm. It is now on Mon 8 Feb, 8:00 pm, and your tickets are good for it. Can you not come? Give them back by Tue 12 Jan, 5:30 pm and get all of your money back.',
    );
    expect(textFor({ paidMinor: 0 })).toContain('5:30 pm, so that others can come.');
    expect(textFor({ paidMinor: 0 })).not.toContain('money');
  });

  it('sends whoever paid at the box office to the organizer', () => {
    const text = textFor({ returnBy: null });
    expect(text).toContain('only the organizer can give back');
    expect(text).not.toContain('Give them back by');
  });

  it('says before giving back what comes of it', () => {
    expect(returnConsequences(2, '₹2,000')).toBe(
      'They stop working at once, and somebody else can buy the places. You get all of your ₹2,000 back, the way you paid. Banks usually take 5 to 7 working days. This cannot be undone.',
    );
    expect(returnConsequences(1, null)).toBe(
      'It stops working at once, and somebody else can buy the place. There was nothing to pay, so there is nothing to send back. This cannot be undone.',
    );
  });
});
