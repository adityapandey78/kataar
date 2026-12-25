import Link from 'next/link';
import { TICKET_STATUS } from '@kataar/shared';
import { Code } from '@/common/components/icons';
import { Poster } from '@/common/components/poster';
import { placeOf, sectionOf, stockStyle } from '@/common/components/ticket';
import { TICKET_STOCK } from '@/common/constants/looks';
import { eventDays } from '@/common/helpers/event-days';
import { MovedNotice } from '@/modules/tickets/components/moved-notice';
import type { Ticket } from '@/modules/tickets/types/tickets';

/** All of a person's tickets for one show. `storeName` where shows of several stores stand together. */
export const EventTickets = ({
  storeSlug,
  storeName,
  tickets,
  now,
  gone = false,
  as: Heading = 'h2',
  onReturned,
}: {
  storeSlug: string;
  storeName?: string;
  tickets: Ticket[];
  now: number;
  gone?: boolean;
  as?: 'h2' | 'h3';
  onReturned(): Promise<unknown>;
}) => {
  const { event } = tickets[0]!;
  return (
    <section>
      <Heading className="text-2xl leading-tight font-bold tracking-[-0.02em]">
        {event.name}
      </Heading>
      <p className="mt-1 mb-5 text-mute">
        {eventDays(event, event.timezone, now)}
        <br />
        {event.venue}
        {storeName && `, sold by ${storeName}`}
      </p>
      {!gone && (
        <div className="mb-5 empty:hidden">
          <MovedNotice {...{ storeSlug, tickets, now, onReturned }} />
        </div>
      )}
      <Stubs storeSlug={storeSlug} tickets={tickets} gone={gone} />
    </section>
  );
};

export const Stubs = ({
  storeSlug,
  tickets,
  gone = false,
}: {
  storeSlug: string;
  tickets: Ticket[];
  gone?: boolean;
}) => {
  return (
    <ul className="grid gap-3">
      {tickets.map((ticket) => (
        <li key={ticket.id}>
          <Stub href={`/${storeSlug}/tickets/${ticket.id}`} ticket={ticket} gone={gone} />
        </li>
      ))}
    </ul>
  );
};

const Stub = ({ href, ticket, gone }: { href: string; ticket: Ticket; gone: boolean }) => {
  const cancelled = ticket.status === TICKET_STATUS.CANCELLED;
  const grey = cancelled || gone;
  return (
    <Link
      href={href}
      className="stub-link block"
      style={stockStyle(ticket.event.id, grey ? TICKET_STOCK.CANCELLED : TICKET_STOCK.PRINTED)}
    >
      <span className="stub">
        <Poster
          strip
          seed={ticket.event.id}
          className={`!rounded-none !shadow-none ${grey ? 'grayscale' : ''}`}
        />
        <span className="flex min-w-0 items-center justify-between gap-3 py-5 pr-5 pl-6">
          <span className="min-w-0">
            <span className="block text-[0.9375rem] leading-tight font-semibold">
              {ticket.seat ? sectionOf(ticket) : ticket.ticketType}
            </span>
            <span
              className={`display mt-1.5 block text-[1.75rem] lg:text-4xl ${cancelled ? 'line-through decoration-2' : ''}`}
            >
              {ticket.seat ? placeOf(ticket) : ticket.section}
            </span>
          </span>
          {cancelled && <span className="stamp label shrink-0 px-2 py-1">Cancelled</span>}
          {!grey && (
            <span className="flex shrink-0 items-center gap-2 font-bold underline decoration-2 underline-offset-4 max-lg:sr-only">
              <Code />
              Show code
            </span>
          )}
        </span>
      </span>
    </Link>
  );
};
