import type { DomainEvent } from '../../common/events/domain-events.js';
import type { MailMessage } from '../../common/mail/mail.service.js';

export interface EmailedBooking {
  to: string;
  organizer: string;
  event: string;
  venue: string;
  timezone: string;
  startsAt: Date;
  totalMinor: number;
  currency: string;
  tickets: { section: string; seat: { row: string; number: number } | null }[];
  ticketsUrl: string;
}

export function bookingEmail(type: DomainEvent['type'], booking: EmailedBooking): MailMessage {
  const when = new Intl.DateTimeFormat('en-IN', { dateStyle: 'full', timeStyle: 'short', timeZone: booking.timezone }).format(booking.startsAt);
  const total = formatMoney(booking.totalMinor, booking.currency);
  const what = `${booking.event}\n${when}\n${booking.venue}\n\n${ticketLines(booking.tickets).join('\n')}`;
  switch (type) {
    case 'booking.confirmed':
      return {
        to: booking.to,
        subject: `Your tickets for ${booking.event}`,
        text: `You're going!\n\n${what}\n\nPaid: ${total}\n\nYour tickets: ${booking.ticketsUrl}\nThe entry code changes every 30 seconds, so open the page at the gate; a screenshot will not work.\n\n${booking.organizer}, through Kataar`,
      };
    case 'booking.cancelled':
      return {
        to: booking.to,
        subject: `Your booking for ${booking.event} was cancelled`,
        text: `This booking was cancelled and its tickets no longer work.\n\n${what}\n\n${total} is on its way back to the payment method you used. Banks usually take 5 to 7 working days.\n\n${booking.organizer}, through Kataar`,
      };
  }
}

/** One line per seat, then one per standing section with its count. */
function ticketLines(tickets: EmailedBooking['tickets']): string[] {
  const standing = Map.groupBy(tickets.filter((ticket) => ticket.seat === null), (ticket) => ticket.section);
  return [
    ...tickets.flatMap(({ section, seat }) => (seat ? [`${section}, row ${seat.row}, seat ${seat.number}`] : [])),
    ...[...standing].map(([section, places]) => `${places.length} x ${section}`),
  ];
}

/** Minor units to text, with as many decimals as the currency has (2 for INR, 0 for JPY). */
function formatMoney(minor: number, currency: string): string {
  const format = new Intl.NumberFormat('en-IN', { style: 'currency', currency });
  return format.format(minor / 10 ** (format.resolvedOptions().maximumFractionDigits ?? 2));
}
