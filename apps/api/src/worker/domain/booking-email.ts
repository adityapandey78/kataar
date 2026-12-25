import { addressLine, WEBHOOK_EVENT } from '@kataar/shared';
import type { DomainEvent } from '@/common/events/domain-events.js';
import type { MailMessage } from '@/common/mail/mail.service.js';
import { PAID_TO, type PaidTo } from '@/worker/constants/worker.js';
import { dayAndMonth, formatMoney, whenLines } from '@/worker/domain/words.js';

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
  /** Its buyer has given it back, and nobody else decided it. */
  isGivenBack: boolean;
  currency: string;
  /** Null: the tickets were free. */
  paidTo: PaidTo | null;
  tickets: { section: string; gate: string | null; seat: { row: string; number: number } | null }[];
  ticketsUrl: string;
  /** Opens the calendar of a phone or a computer. Null for a pass, which is for several days. */
  calendarUrl: string | null;
  /** Set for a sale at the box office. Its buyer has no account to show a code from, so this is what they say at the door. */
  reference: string | null;
}

export const bookingEmail = (type: DomainEvent['type'], booking: EmailedBooking): MailMessage => {
  const paid = formatMoney(booking.paidMinor, booking.currency);
  const what = `${booking.event}\n${whenLines(booking).join('\n')}\n${[booking.venue, addressLine(booking)].filter(Boolean).join(', ')}\n\n${ticketLines(booking.tickets, type === WEBHOOK_EVENT.BOOKING_CONFIRMED).join('\n')}`;
  const from = `${booking.organizer}, through Kataar`;
  switch (type) {
    case WEBHOOK_EVENT.BOOKING_CONFIRMED:
      return {
        to: booking.to,
        subject: `Your tickets for ${booking.event}`,
        text: [
          "You're going!",
          what,
          paidLine(booking, paid),
          [
            booking.reference === null
              ? `Your tickets: ${booking.ticketsUrl}`
              : `Your order number: ${booking.reference}`,
            booking.calendarUrl && `Add to your calendar: ${booking.calendarUrl}`,
          ]
            .filter(Boolean)
            .join('\n'),
          booking.reference === null
            ? 'Open that page at the gate. The code on it changes every 30 seconds, so a screenshot will not work.\nIf the signal is weak there, open the page a few minutes before you go in.'
            : 'Show this email at the gate, or say the number.',
          from,
        ].join('\n\n'),
      };
    case WEBHOOK_EVENT.BOOKING_CANCELLED:
      if (booking.isEventOff) {
        return {
          to: booking.to,
          // With its day: of a series, the others go ahead
          subject: `${booking.event} on ${dayAndMonth(booking)} is cancelled`,
          text: [
            `${booking.organizer} has called it off, so please do not go there. Your tickets no longer work.`,
            what,
            moneyBack(booking, paid),
            from,
          ].join('\n\n'),
        };
      }
      if (booking.paidTo !== PAID_TO.KATAAR) {
        return {
          to: booking.to,
          subject: `Your order for ${booking.event} is cancelled`,
          text: ['Its tickets no longer work.', what, moneyBack(booking, paid), from].join('\n\n'),
        };
      }
      return {
        to: booking.to,
        subject: booking.isGivenBack
          ? `You gave back your tickets for ${booking.event}`
          : `Your order for ${booking.event} is being refunded`,
        text: [
          booking.isGivenBack
            ? 'It worked, and these tickets no longer do.'
            : `${booking.organizer} has refunded this order, so its tickets no longer work.`,
          what,
          `${paid} is on its way back to where you paid from. Banks usually take 5 to 7 working days.\nYou do not need to do anything.`,
          from,
        ].join('\n\n'),
      };
  }
};

const moneyBack = ({ paidTo, organizer }: EmailedBooking, paid: string): string => {
  switch (paidTo) {
    case PAID_TO.KATAAR:
      return `You get all your money back: ${paid} is on its way to where you paid from. Banks usually take 5 to 7 working days.\nYou do not need to do anything.`;
    case PAID_TO.ORGANIZER:
      return `You paid ${organizer} directly, so please ask them for your ${paid} back.`;
    case null:
      return 'Your tickets were free, so there is no money to send back.';
  }
};

const paidLine = (
  { paidMinor, bookingFeeMinor, currency }: EmailedBooking,
  paid: string,
): string => {
  if (paidMinor === 0) {
    return 'Free';
  }
  return bookingFeeMinor === 0
    ? `Paid: ${paid}`
    : `Paid: ${paid}. That includes Kataar's booking fee of ${formatMoney(bookingFeeMinor, currency)}, with GST.`;
};

/** One line per seat, then one per standing section with its count, and the way in while they work. */
const ticketLines = (tickets: EmailedBooking['tickets'], valid: boolean): string[] => {
  const standing = Map.groupBy(
    tickets.filter((ticket) => ticket.seat === null),
    (ticket) => ticket.section,
  );
  const enter = (gate: string | null | undefined) =>
    valid && gate ? `. Enter by ${gate.replaceAll(/\s+/g, ' ')}` : '';
  return [
    ...tickets.flatMap(({ section, gate, seat }) =>
      seat ? [`${section}, row ${seat.row}, seat ${seat.number}${enter(gate)}`] : [],
    ),
    ...[...standing].map(
      ([section, places]) => `${places.length} x ${section}${enter(places[0]?.gate)}`,
    ),
  ];
};
