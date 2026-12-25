import { addressLine, WEBHOOK_EVENT } from '@kataar/shared';
import type { DomainEvent } from '@/common/events/domain-events.js';
import { dayAndMonth } from '@/common/helpers/dates.js';
import type { MailMessage } from '@/common/types/mail.js';
import { PAID_TO } from '@/worker/constants/worker.js';
import { formatMoney, whenLines } from '@/worker/domain/words.js';
import type { EmailedBooking } from '@/worker/types/domain.js';

export const bookingEmail = (type: DomainEvent['type'], booking: EmailedBooking): MailMessage => {
  switch (type) {
    case WEBHOOK_EVENT.BOOKING_CONFIRMED:
      return confirmed(booking);
    case WEBHOOK_EVENT.BOOKING_CANCELLED:
      if (booking.isEventOff) {
        return eventCalledOff(booking);
      }
      return booking.paidTo === PAID_TO.KATAAR ? refunded(booking) : orderCancelled(booking);
  }
};

const confirmed = (booking: EmailedBooking): MailMessage => {
  const { to, event, reference, ticketsUrl, calendarUrl } = booking;
  const whereTheTicketsAre =
    reference === null ? `Your tickets: ${ticketsUrl}` : `Your order number: ${reference}`;
  return {
    to,
    subject: `Your tickets for ${event}`,
    text: paragraphs(
      "You're going!",
      eventAndTickets(booking, { showGates: true }),
      paidLine(booking),
      [whereTheTicketsAre, calendarUrl && `Add to your calendar: ${calendarUrl}`]
        .filter(Boolean)
        .join('\n'),
      reference === null
        ? 'Open that page at the gate. The code on it changes every 30 seconds, so a screenshot will not work.\nIf the signal is weak there, open the page a few minutes before you go in.'
        : 'Show this email at the gate, or say the number.',
      signature(booking),
    ),
  };
};

const eventCalledOff = (booking: EmailedBooking): MailMessage => ({
  to: booking.to,
  // With its day: of a series, the others go ahead
  subject: `${booking.event} on ${dayAndMonth(booking)} is cancelled`,
  text: paragraphs(
    `${booking.organizer} has called it off, so please do not go there. Your tickets no longer work.`,
    eventAndTickets(booking),
    moneyBack(booking),
    signature(booking),
  ),
});

const orderCancelled = (booking: EmailedBooking): MailMessage => ({
  to: booking.to,
  subject: `Your order for ${booking.event} is cancelled`,
  text: paragraphs(
    'Its tickets no longer work.',
    eventAndTickets(booking),
    moneyBack(booking),
    signature(booking),
  ),
});

const refunded = (booking: EmailedBooking): MailMessage => {
  const { to, event, organizer, isGivenBack } = booking;
  return {
    to,
    subject: isGivenBack
      ? `You gave back your tickets for ${event}`
      : `Your order for ${event} is being refunded`,
    text: paragraphs(
      isGivenBack
        ? 'It worked, and these tickets no longer do.'
        : `${organizer} has refunded this order, so its tickets no longer work.`,
      eventAndTickets(booking),
      `${amountPaid(booking)} is on its way back to where you paid from. Banks usually take 5 to 7 working days.\nYou do not need to do anything.`,
      signature(booking),
    ),
  };
};

const paragraphs = (...texts: string[]) => texts.join('\n\n');

const signature = ({ organizer }: EmailedBooking) => `${organizer}, through Kataar`;

const amountPaid = ({ paidMinor, currency }: EmailedBooking) => formatMoney(paidMinor, currency);

const eventAndTickets = (booking: EmailedBooking, { showGates = false } = {}): string => {
  const place = [booking.venue, addressLine(booking)].filter(Boolean).join(', ');
  return paragraphs(
    [booking.event, ...whenLines(booking), place].join('\n'),
    ticketLines(booking.tickets, showGates).join('\n'),
  );
};

const moneyBack = (booking: EmailedBooking): string => {
  const paid = amountPaid(booking);
  switch (booking.paidTo) {
    case PAID_TO.KATAAR:
      return `You get all your money back: ${paid} is on its way to where you paid from. Banks usually take 5 to 7 working days.\nYou do not need to do anything.`;
    case PAID_TO.ORGANIZER:
      return `You paid ${booking.organizer} directly, so please ask them for your ${paid} back.`;
    case null:
      return 'Your tickets were free, so there is no money to send back.';
  }
};

const paidLine = (booking: EmailedBooking): string => {
  const { paidMinor, bookingFeeMinor, currency } = booking;
  const paid = amountPaid(booking);
  if (paidMinor === 0) {
    return 'Free';
  }
  return bookingFeeMinor === 0
    ? `Paid: ${paid}`
    : `Paid: ${paid}. That includes Kataar's booking fee of ${formatMoney(bookingFeeMinor, currency)}, with GST.`;
};

/** One line per seat, then one per standing section with its count. */
const ticketLines = (tickets: EmailedBooking['tickets'], showGates: boolean): string[] => {
  const enterBy = (gate: string | null | undefined) =>
    showGates && gate ? `. Enter by ${gate.replaceAll(/\s+/g, ' ')}` : '';
  const seats = tickets.flatMap(({ section, gate, seat }) =>
    seat ? [`${section}, row ${seat.row}, seat ${seat.number}${enterBy(gate)}`] : [],
  );
  const standing = Map.groupBy(
    tickets.filter(({ seat }) => seat === null),
    ({ section }) => section,
  );
  return [
    ...seats,
    ...[...standing].map(
      ([section, places]) => `${places.length} x ${section}${enterBy(places[0]?.gate)}`,
    ),
  ];
};
