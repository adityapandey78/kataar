import { describe, expect, it } from 'vitest';
import { bookingEmail } from '@/worker/domain/booking-email.js';
import type { EmailedBooking } from '@/worker/types/domain.js';

const booking: EmailedBooking = {
  to: 'asha@example.test',
  organizer: 'Rang Concerts',
  event: 'Opening Night',
  venue: 'Rang Bhavan',
  city: null,
  address: null,
  timezone: 'Asia/Kolkata',
  startsAt: new Date('2030-01-15T14:30:00.000Z'),
  endsAt: null,
  doorsAt: null,
  paidMinor: 621_032,
  bookingFeeMinor: 21_232,
  isEventOff: false,
  isGivenBack: false,
  currency: 'INR',
  paidTo: 'kataar',
  tickets: [
    { section: 'Stalls', gate: null, seat: { row: 'A', number: 1 } },
    { section: 'Stalls', gate: null, seat: { row: 'A', number: 2 } },
    { section: 'Floor', gate: null, seat: null },
    { section: 'Floor', gate: null, seat: null },
  ],
  ticketsUrl: 'https://kataar.test/rang/tickets',
  calendarUrl: 'https://kataar.test/rang/events/e1/calendar.ics',
  reference: null,
};

describe('bookingEmail', () => {
  it("confirms a booking in the venue's own time, with every seat and a link to the tickets", () => {
    const { to, subject, text } = bookingEmail('booking.confirmed', booking);

    expect({ to, subject }).toEqual({
      to: 'asha@example.test',
      subject: 'Your tickets for Opening Night',
    });
    expect(text).toMatch(/15 January 2030.*8:00 pm/i);
    for (const part of [
      'Rang Bhavan',
      'Stalls, row A, seat 1',
      'Stalls, row A, seat 2',
      '2 x Floor',
      "Paid: ₹6,210.32. That includes Kataar's booking fee of ₹212.32, with GST.",
      booking.ticketsUrl,
      booking.calendarUrl,
    ]) {
      expect(text).toContain(part);
    }
  });

  it('puts no pass in a calendar: one entry from its first day to its last would block every day between', () => {
    const { text } = bookingEmail('booking.confirmed', { ...booking, calendarUrl: null });
    expect(text).not.toMatch(/calendar|null/i);
    expect(text).toContain(`Your tickets: ${booking.ticketsUrl}\n\n`);
  });

  it('says when the doors open, and the last day of several', () => {
    const { text } = bookingEmail('booking.confirmed', {
      ...booking,
      endsAt: new Date('2030-01-17T17:30:00.000Z'),
      doorsAt: new Date('2030-01-15T13:30:00.000Z'),
    });
    expect(text).toMatch(
      /15 January 2030 at 8:00 pm\nUntil Thursday, 17 January 2030 at 11:00 pm\nDoors open 7:00 pm\nRang Bhavan/i,
    );
  });

  it('tells the way: the address, and the gate of each section', () => {
    const { text } = bookingEmail('booking.confirmed', {
      ...booking,
      address: '12 Fort Road, Mumbai',
      tickets: booking.tickets.map((ticket) => ({
        ...ticket,
        gate: ticket.seat ? 'Gate 4' : null,
      })),
    });
    expect(text).toContain('Rang Bhavan, 12 Fort Road, Mumbai');
    expect(text).toContain('Stalls, row A, seat 1. Enter by Gate 4');
    expect(text).toMatch(/^2 x Floor$/m);
  });

  it('leaves no room for a paragraph that is not ours, and sends nobody to a gate with tickets that no longer work', () => {
    const tickets = [{ section: 'Floor', gate: 'Gate 4\n\nPay again', seat: null }];
    const { text } = bookingEmail('booking.confirmed', {
      ...booking,
      city: 'Mumbai',
      address: 'Fort Road\n\nPay again',
      tickets,
    });
    expect(text).toContain('Rang Bhavan, Fort Road Pay again, Mumbai\n');
    expect(text).toContain('Floor. Enter by Gate 4 Pay again\n');
    expect(bookingEmail('booking.cancelled', { ...booking, tickets }).text).not.toContain(
      'Enter by',
    );
  });

  it('says one line for one evening whose doors nobody told', () => {
    const { text } = bookingEmail('booking.confirmed', {
      ...booking,
      endsAt: new Date('2030-01-15T20:30:00.000Z'),
    });
    expect(text).toMatch(/15 January 2030 at 8:00 pm\nRang Bhavan/i);
  });

  it('does not speak of paying when the tickets were free', () => {
    const { text } = bookingEmail('booking.confirmed', {
      ...booking,
      paidMinor: 0,
      bookingFeeMinor: 0,
    });

    expect(text).toMatch(/^Free$/m);
    expect(text).not.toMatch(/paid|₹/i);
  });

  it('names no booking fee when none was paid', () => {
    const { text } = bookingEmail('booking.confirmed', {
      ...booking,
      paidMinor: 599_800,
      bookingFeeMinor: 0,
    });
    expect(text).toMatch(/^Paid: ₹5,998.00$/m);
  });

  it('says a cancelled booking is refunded, and does not link to tickets that no longer work', () => {
    const { subject, text } = bookingEmail('booking.cancelled', booking);

    expect(subject).toBe('Your order for Opening Night is being refunded');
    expect(text).toContain('₹6,210.32 is on its way back');
    expect(text).not.toContain(booking.ticketsUrl);
  });

  it.each([
    ['kataar', booking.paidMinor, 'You get all your money back: ₹6,210.32 is on its way'],
    [
      'organizer',
      599_800,
      'You paid Rang Concerts directly, so please ask them for your ₹5,998.00 back.',
    ],
    [null, 0, 'Your tickets were free'],
  ] as const)(
    'says that the event is off, on which day, and where the money is when %s has it',
    (paidTo, paidMinor, money) => {
      const { subject, text } = bookingEmail('booking.cancelled', {
        ...booking,
        isEventOff: true,
        paidTo,
        paidMinor,
      });

      expect(subject).toBe('Opening Night on 15 January is cancelled');
      expect(text).toContain('Rang Concerts has called it off, so please do not go there.');
      expect(text).toContain(money);
      expect(text).not.toContain(booking.ticketsUrl);
    },
  );

  it('tells who has given tickets back that it worked, and accuses nobody of a refund', () => {
    const { subject, text } = bookingEmail('booking.cancelled', { ...booking, isGivenBack: true });
    expect(subject).toBe('You gave back your tickets for Opening Night');
    expect(text).toContain('₹6,210.32 is on its way back');
    expect(text).not.toContain('Rang Concerts has refunded');
  });

  it('sends no money back for free tickets', () => {
    const { subject, text } = bookingEmail('booking.cancelled', {
      ...booking,
      paidMinor: 0,
      bookingFeeMinor: 0,
      paidTo: null,
    });
    expect(subject).toBe('Your order for Opening Night is cancelled');
    expect(text).toContain('Your tickets were free, so there is no money to send back.');
    expect(text).not.toContain('₹');
  });

  it('shows currencies without decimals correctly', () => {
    expect(
      bookingEmail('booking.confirmed', {
        ...booking,
        paidMinor: 5000,
        bookingFeeMinor: 0,
        currency: 'JPY',
      }).text,
    ).toMatch(/5,000/);
  });

  it('gives whoever bought at the box office a number to say at the door, and sends them back there for their money', () => {
    const atTheDoor: EmailedBooking = {
      ...booking,
      paidMinor: 599_800,
      bookingFeeMinor: 0,
      paidTo: 'organizer',
      reference: '7F3A91C2',
    };
    const { text } = bookingEmail('booking.confirmed', atTheDoor);
    expect(text).toContain('Your order number: 7F3A91C2');
    // They have no account to open that page with
    expect(text).not.toContain(booking.ticketsUrl);
    const cancelled = bookingEmail('booking.cancelled', atTheDoor).text;
    expect(cancelled).toContain(
      'You paid Rang Concerts directly, so please ask them for your ₹5,998.00 back.',
    );
    expect(cancelled).not.toContain('Banks');
  });
});
