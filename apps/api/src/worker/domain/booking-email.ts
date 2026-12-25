import { addressLine, daysOf } from '@kataar/shared';
import type { DomainEvent } from '@/common/events/domain-events.js';
import type { MailMessage } from '@/common/mail/mail.service.js';
import { formatMoney } from '@/worker/domain/words.js';

export interface EmailedBooking {
  to: string;
  organizer: string;
  event: string;
  venue: string;
  city: string | null;
  address: string | null;
  timezone: string;
  startsAt: Date;
  endsAt: Date | null;
  doorsAt: Date | null;
  /** All that the buyer paid, and which part of it was Kataar's. */
  paidMinor: number;
  bookingFeeMinor: number;
  /** The organizer has called off the whole event, and not only refunded this order. */
  isEventOff: boolean;
  currency: string;
  /** Null: the tickets were free. */
  paidTo: 'kataar' | 'organizer' | null;
  tickets: { section: string; gate: string | null; seat: { row: string; number: number } | null }[];
  ticketsUrl: string;
  /** Opens the calendar of a phone or a computer. Null for a pass, which is for several days. */
  calendarUrl: string | null;
}

export function bookingEmail(type: DomainEvent['type'], booking: EmailedBooking): MailMessage {
  const paid = formatMoney(booking.paidMinor, booking.currency);
  const what = `${booking.event}\n${whenLines(booking).join('\n')}\n${[booking.venue, addressLine(booking)].filter(Boolean).join(', ')}\n\n${ticketLines(booking.tickets, type === 'booking.confirmed').join('\n')}`;
  const from = `${booking.organizer}, through Kataar`;
  switch (type) {
    case 'booking.confirmed':
      return {
        to: booking.to,
        subject: `Your tickets for ${booking.event}`,
        text: [
          "You're going!",
          what,
          paidLine(booking, paid),
          [`Your tickets: ${booking.ticketsUrl}`, booking.calendarUrl && `Add to your calendar: ${booking.calendarUrl}`].filter(Boolean).join('\n'),
          'Open that page at the gate. The code on it changes every 30 seconds, so a screenshot will not work.\nIf the signal is weak there, open the page a few minutes before you go in.',
          from,
        ].join('\n\n'),
      };
    case 'booking.cancelled':
      if (booking.isEventOff) {
        // With its day: of a series, the others go ahead
        const day = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', timeZone: booking.timezone }).format(booking.startsAt);
        return {
          to: booking.to,
          subject: `${booking.event} on ${day} is cancelled`,
          text: [`${booking.organizer} has called it off, so please do not go there. Your tickets no longer work.`, what, moneyBack(booking, paid), from].join('\n\n'),
        };
      }
      return {
        to: booking.to,
        subject: `Your order for ${booking.event} is being refunded`,
        text: [
          `${booking.organizer} has refunded this order, so its tickets no longer work.`,
          what,
          `${paid} is on its way back to where you paid from. Banks usually take 5 to 7 working days.\nYou do not need to do anything.`,
          from,
        ].join('\n\n'),
      };
  }
}

function moneyBack({ paidTo, organizer }: EmailedBooking, paid: string): string {
  switch (paidTo) {
    case 'kataar':
      return `You get all your money back: ${paid} is on its way to where you paid from. Banks usually take 5 to 7 working days.\nYou do not need to do anything.`;
    case 'organizer':
      return `You paid ${organizer} directly, so please ask them for your ${paid} back.`;
    case null:
      return 'Your tickets were free, so there is no money to send back.';
  }
}

function paidLine({ paidMinor, bookingFeeMinor, currency }: EmailedBooking, paid: string): string {
  if (paidMinor === 0) return 'Free';
  return bookingFeeMinor === 0 ? `Paid: ${paid}` : `Paid: ${paid}. That includes Kataar's booking fee of ${formatMoney(bookingFeeMinor, currency)}, with GST.`;
}

/** The start, the end when it is on another day, and the doors. */
function whenLines({ startsAt, endsAt, doorsAt, timezone }: EmailedBooking): string[] {
  const inFull = new Intl.DateTimeFormat('en-IN', { dateStyle: 'full', timeStyle: 'short', timeZone: timezone });
  const { first, last } = daysOf({ startsAt, endsAt }, timezone);
  return [
    inFull.format(startsAt),
    ...(endsAt && last > first ? [`Until ${inFull.format(endsAt)}`] : []),
    ...(doorsAt ? [`Doors open ${new Intl.DateTimeFormat('en-IN', { timeStyle: 'short', timeZone: timezone }).format(doorsAt)}`] : []),
  ];
}

/** One line per seat, then one per standing section with its count, and the way in while they work. */
function ticketLines(tickets: EmailedBooking['tickets'], valid: boolean): string[] {
  const standing = Map.groupBy(tickets.filter((ticket) => ticket.seat === null), (ticket) => ticket.section);
  const enter = (gate: string | null | undefined) => (valid && gate ? `. Enter by ${gate.replaceAll(/\s+/g, ' ')}` : '');
  return [
    ...tickets.flatMap(({ section, gate, seat }) => (seat ? [`${section}, row ${seat.row}, seat ${seat.number}${enter(gate)}`] : [])),
    ...[...standing].map(([section, places]) => `${places.length} x ${section}${enter(places[0]?.gate)}`),
  ];
}
